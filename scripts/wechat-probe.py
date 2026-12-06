"""微信本地库可行性探测：能取密钥 + 能解密 + 能读消息。

在要探测的机器上运行（需要该机微信已登录）：
    pip install psutil pandas cryptography zstandard
    python wechat-probe.py "D:\\App_Data\\WeChat\\xwechat_files\\<账号>\\db_storage"

依赖 wxchat-analysis 的 core 目录，放在脚本同级或改 sys.path。
只读原始库，明文只写到临时目录，跑完可删。
"""

import sys
import tempfile
from pathlib import Path

CORE = Path(__file__).resolve().parent / "wxchat-analysis"
sys.path.insert(0, str(CORE))

from core.contacts import load_contacts  # noqa: E402
from core.decrypt import decrypt_database  # noqa: E402
from core.key_extract import extract_keys  # noqa: E402
from core.messages import contact_activity, load_messages  # noqa: E402
from core.paths import message_databases  # noqa: E402
from core.version import weixin_processes  # noqa: E402


def main() -> int:
    if len(sys.argv) < 2:
        print('用法: python wechat-probe.py "<db_storage 路径>"')
        return 2

    src = Path(sys.argv[1])
    if not src.exists():
        print("路径不存在:", src)
        return 2

    dbs = message_databases(src / "message")
    contact_db = src / "contact" / "contact.db"
    if not dbs or not contact_db.exists():
        print("目录里找不到 contact/message 库，确认选的是 db_storage")
        return 2

    print("消息分片:", [p.name for p in dbs])
    print("微信进程:", [(p.pid, p.name()) for p in weixin_processes()] or "无（请先登录电脑版微信）")

    keys = extract_keys({"contact": contact_db, "message_0": dbs[0]})
    for name, key in keys.items():
        print(f"  ✓ {name} 密钥验证通过（{len(key)} bytes）")
    if len(keys) < 2:
        print("✗ 密钥不全，当前版本可能不兼容")
        return 1

    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        plain_contact = out / "contact.db"
        plain_msg = out / "message_0.db"
        decrypt_database(contact_db, plain_contact, keys["contact"])
        decrypt_database(dbs[0], plain_msg, keys["message_0"])

        contacts = load_contacts(plain_contact)
        names = [str(u) for u in contacts["username"].head(400)]
        activity = {k: v for k, v in contact_activity([plain_msg], names).items() if v}
        if not activity:
            print("✗ 没有可读的会话")
            return 1

        target = max(activity, key=activity.get)
        df = load_messages([plain_msg], target)
        print(f"  ✓ 读取到 {len(df)} 条消息（示例联系人 {target[:12]}…）")
        print("  时间范围:", df["timestamp"].min(), "→", df["timestamp"].max())
        print("  发送方:", df["sender"].value_counts().to_dict())
        print("\n结论: 可自动读取，能接一键导入")

    print("明文副本已随临时目录清理")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
