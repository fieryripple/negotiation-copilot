"""微信聊天记录 → 谈参 一键同步。

用法：
    python collector.py --setup      # 首次：登录 + 绑定联系人对
    python collector.py              # 同步（可挂计划任务）
    python collector.py --dry-run    # 只看会切成几段，不入库
    python collector.py --days 7     # 覆盖同步范围
"""

import argparse
import json
import sys
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse

BASE = Path(__file__).resolve().parent
CONFIG = BASE / "config.json"
CORE = BASE / "wxchat-analysis"
WORK = BASE / "workspace"

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def die(message: str) -> None:
    print(f"✗ {message}")
    raise SystemExit(1)


def load_config() -> dict:
    if not CONFIG.exists():
        die("还没有配置文件，先跑 python collector.py --setup")
    return json.loads(CONFIG.read_text(encoding="utf-8"))


def save_config(config: dict) -> None:
    CONFIG.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"配置已保存: {CONFIG}")


def load_core():
    if not CORE.exists():
        die("缺少 wxchat-analysis 目录，把它放到 collector/ 下面")
    sys.path.insert(0, str(CORE))
    from core.contacts import load_contacts
    from core.decrypt import decrypt_database
    from core.key_extract import extract_keys
    from core.messages import contact_activity, load_messages, resolve_self_username
    from core.paths import message_databases

    return {
        "load_contacts": load_contacts,
        "decrypt_database": decrypt_database,
        "extract_keys": extract_keys,
        "contact_activity": contact_activity,
        "load_messages": load_messages,
        "resolve_self_username": resolve_self_username,
        "message_databases": message_databases,
    }


class Api:
    def __init__(self, server: str, email: str, password: str):
        try:
            import requests
        except ImportError:
            die("缺少 requests：pip install requests")

        self.base = server.rstrip("/")
        self.http = requests.Session()
        host = urlparse(self.base).hostname or ""
        # 本地地址绕开系统代理，否则会被代理转成重定向死循环
        if host in ("localhost", "127.0.0.1", "::1"):
            self.http.trust_env = False

        self.session_file = WORK / "session.txt"
        self.session_file.parent.mkdir(parents=True, exist_ok=True)

        # 复用上次的登录态，否则频繁同步会撞登录限流
        cached = self.session_file.read_text(encoding="utf-8").strip() if self.session_file.exists() else ""
        if cached:
            # 不指定 domain：localhost 会被当成公共后缀，带 domain 的 cookie 发不出去
            self.http.cookies.set("tp_session", cached)
            if self.http.get(f"{self.base}/api/auth/me", timeout=15).status_code == 200:
                print("✓ 已复用登录态")
                return

        res = self.http.post(
            f"{self.base}/api/auth/login",
            json={"email": email, "password": password},
            timeout=20,
        )
        if res.status_code != 200:
            body = res.json() if res.headers.get("content-type", "").startswith("application/json") else {}
            die(f"登录失败（{res.status_code}）：{body.get('message') or res.text[:80]}")

        token = self.http.cookies.get("tp_session")
        if token:
            self.session_file.write_text(token, encoding="utf-8")
        print("✓ 已登录服务端")

    def get(self, path: str):
        res = self.http.get(f"{self.base}{path}", timeout=30)
        res.raise_for_status()
        return res.json()["data"]

    def post(self, path: str, payload: dict):
        res = self.http.post(f"{self.base}{path}", json=payload, timeout=120)
        body = res.json()
        if not body.get("ok"):
            detail = body.get("details")
            if detail:
                detail = "；".join(
                    f"{'.'.join(str(x) for x in item.get('path', []))} {item.get('message', '')}"
                    for item in detail[:3]
                )
            die(f"{path} 失败：{body.get('message')}{'（' + detail + '）' if detail else ''}")
        return body["data"]

    def customers(self):
        return self.get("/api/customers")

    def customer(self, customer_id: str):
        return self.get(f"/api/customers/{customer_id}")

    def preview(self, text: str, gap: int):
        return self.post("/api/records/import/preview", {"text": text, "gapMinutes": gap})

    def commit(self, payload: dict):
        return self.post("/api/records/import", payload)


def prepare_plain(db_storage: Path, core) -> list[Path]:
    """解密数据库，缓存到 workspace/plain"""
    plain_dir = WORK / "plain"
    plain_dir.mkdir(parents=True, exist_ok=True)
    sources = {"contact": db_storage / "contact" / "contact.db"}
    for db in core["message_databases"](db_storage / "message"):
        sources[db.stem] = db

    keys = core["extract_keys"](sources)
    if len(keys) != len(sources):
        die("密钥未全部验证通过，当前微信版本可能不兼容。请改用手动粘贴导入。")

    out: list[Path] = []
    for name, src in sources.items():
        dst = plain_dir / f"{name}.db"
        stale = not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime
        if stale:
            core["decrypt_database"](src, dst, keys[name])
        out.append(dst)
    return out


def build_text(df, days: int, peer_label: str, self_name: str) -> str:
    cutoff = datetime.now() - timedelta(days=days)
    rows = df[(df["timestamp"] >= cutoff) & (df["content"].astype(str).str.len() > 0)]
    if rows.empty:
        return ""

    def who(sender: str) -> str:
        return {"我": self_name, "对方": peer_label}.get(sender, "未知")

    lines = [
        f"[{row['timestamp']:%Y-%m-%d %H:%M}] {who(row['sender'])}：{str(row['content']).strip()}"
        for _, row in rows.iterrows()
    ]
    return "\n".join(lines)


def cmd_setup() -> None:
    core = load_core()
    db_storage = Path(input("微信 db_storage 路径: ").strip().strip('"'))
    if not db_storage.exists():
        die(f"路径不存在：{db_storage}")

    server = input("服务端地址 [http://localhost:3000]: ").strip() or "http://localhost:3000"
    email = input("账号邮箱: ").strip()
    password = input("密码: ").strip()
    api = Api(server, email, password)

    plain = prepare_plain(db_storage, core)
    plain_msg = [p for p in plain if p.name.startswith("message")]
    contacts = core["load_contacts"](next(p for p in plain if p.name == "contact.db"))

    names = [str(u) for u in contacts["username"].head(400)]
    activity = {k: v for k, v in core["contact_activity"](plain_msg, names).items() if v}
    recent = sorted(activity.items(), key=lambda item: item[1], reverse=True)[:20]
    if not recent:
        die("没有可读的会话")

    print("\n最近有聊天的联系人：")
    for i, (username, when) in enumerate(recent, 1):
        row = contacts[contacts["username"] == username]
        label = (row.iloc[0]["remark"] or row.iloc[0]["nick_name"]) if len(row) else username
        print(f"  {i:2}. {label}  （最后消息 {when:%Y-%m-%d %H:%M}）")

    pick = int(input("\n选第几个: ").strip())
    username, _ = recent[pick - 1]
    row = contacts[contacts["username"] == username]
    default_label = (row.iloc[0]["remark"] or row.iloc[0]["nick_name"]) if len(row) else username
    peer_label = input(f"对话方名称 [{default_label}]: ").strip() or default_label

    customers = api.customers()
    print("\n企业：")
    for i, c in enumerate(customers, 1):
        print(f"  {i:2}. {c['company']}")

    pick = int(input("挂到哪个企业: ").strip())
    customer = customers[pick - 1]
    detail = api.customer(customer["id"])

    contact_id = None
    contacts_api = detail.get("contacts") or []
    if contacts_api:
        print("\n联系人：")
        for i, c in enumerate(contacts_api, 1):
            print(f"  {i:2}. {c['name']}{'（主）' if c['isPrimary'] else ''}")
        pick = input("选哪位（回车=主联系人）: ").strip()
        contact_id = contacts_api[int(pick) - 1]["id"] if pick else contacts_api[0]["id"]

    self_name = input("你自己的称呼 [我]: ").strip() or "我"
    days = int(input("默认同步最近几天 [30]: ").strip() or 30)

    save_config(
        {
            "server": server,
            "email": email,
            "password": password,
            "wechat_db": str(db_storage),
            "self_name": self_name,
            "days": days,
            "gap_minutes": 120,
            "mappings": [
                {
                    "wx_user": username,
                    "peer_label": peer_label,
                    "customer_id": customer["id"],
                    "customer_name": customer["company"],
                    "contact_id": contact_id,
                }
            ],
        }
    )
    print("\n下一步：双击 同步.bat 就会同步；要加更多联系人就再跑一次 --setup（会追加）。")


def cmd_sync(dry_run: bool, days_override: int | None) -> None:
    config = load_config()
    core = load_core()
    api = Api(config["server"], config["email"], config["password"])

    db_storage = Path(config["wechat_db"])
    plain = prepare_plain(db_storage, core)
    plain_contact = next(p for p in plain if p.name == "contact.db")
    plain_msg = [p for p in plain if p.name.startswith("message")]

    self_username = None
    try:
        self_username = core["resolve_self_username"](plain_msg, db_storage)
    except Exception:
        self_username = None

    days = days_override or config.get("days", 30)
    gap = config.get("gap_minutes", 120)
    total_created = 0

    for mapping in config.get("mappings", []):
        label = mapping.get("peer_label") or mapping["wx_user"]
        print(f"\n—— {label} → {mapping.get('customer_name', mapping['customer_id'])}")
        df = core["load_messages"](plain_msg, mapping["wx_user"], self_username)
        text = build_text(df, days, label, config.get("self_name", "我"))
        if not text:
            print("  最近没有消息，跳过")
            continue

        preview = api.preview(text, gap)
        segments = preview["segments"]
        print(f"  {preview['total']} 条消息 → {len(segments)} 段")

        if dry_run:
            for seg in segments[:8]:
                print(f"    · {seg['title']}（{seg['count']} 条）")
            continue

        payload = {
            "customerId": mapping["customer_id"],
            "peerName": label,
            "segments": [
                {
                    "title": seg["title"],
                    "startAt": seg["startAt"],
                    "endAt": seg["endAt"],
                    "messages": seg["messages"],
                }
                for seg in segments
            ],
        }
        if mapping.get("contact_id"):
            payload["contactId"] = mapping["contact_id"]

        result = api.commit(payload)
        total_created += result["created"]
        print(f"  新增 {result['created']} 条，跳过重复 {result['skipped']} 条")

    if not dry_run:
        print(f"\n✓ 同步完成，共新增 {total_created} 条谈参")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--setup", action="store_true", help="首次绑定")
    parser.add_argument("--dry-run", action="store_true", help="只预览不入库")
    parser.add_argument("--days", type=int, help="覆盖同步天数")
    args = parser.parse_args()

    try:
        if args.setup:
            cmd_setup()
        else:
            cmd_sync(args.dry_run, args.days)
    except SystemExit:
        raise
    except Exception as error:  # 兜底：任何异常都指向手动导入
        print(f"\n✗ 同步失败：{type(error).__name__}: {error}")
        print("  可以先用网页上的「导入聊天记录」手动粘贴，功能不受影响。")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
