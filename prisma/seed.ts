import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { LONG_TEXTS } from "./demo-long-texts";

const prisma = new PrismaClient();

/**
 * Demo 数据
 * 运行：npm run db:seed
 * 账号密码默认随机生成并打印一次；想固定就用环境变量
 * DEMO_EMAIL / DEMO_PASSWORD（见 .env.example）。
 */
async function main() {
  const email = process.env.DEMO_EMAIL?.trim() || "demo@tamcan.dev";
  const fromEnv = Boolean(process.env.DEMO_PASSWORD?.trim());
  const password = process.env.DEMO_PASSWORD?.trim() || randomBytes(9).toString("base64url");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`用户 ${email} 已存在，先清空再灌数据…`);
    await prisma.user.delete({ where: { email } });
  }

  const user = await prisma.user.create({
    data: {
      email,
      name: "演示账号",
      passwordHash: await hash(password, 10),
    },
  });

  const sceneBank = [
    {
      name: "陈明远",
      company: "海际外贸",
      title: "采购总监",
      channel: "微信",
      tags: ["价格敏感", "决策慢"],
      note: "老客户，做小家电出口，流程上要过财务和老板两道。",
      // 一个企业三个人：采购谈条件、财务卡账期、老板拍板。
      // 谈参挂到具体的人，画像才不会把三个人的性格平均成一个人。
      contacts: [
        { name: "陈明远", title: "采购总监", role: "影响者", isPrimary: true },
        { name: "周敏", title: "财务经理", role: "把关人", isPrimary: false },
        { name: "黄志强", title: "总经理", role: "拍板人", isPrimary: false },
      ],
      records: [
        {
          day: 1,
          title: "首次接触：了解品类与出货节奏",
          text: "第一次和陈总通电话，聊了四十分钟。他们主要做东南亚市场的小家电出口，旺季在 Q2 和 Q4。目前合作的供应商有两家，主要痛点是交期不稳定，去年有一批货迟了两周被客户罚了款。陈总说他们选供应商最看重三点：交期、认证齐全、价格不能高于现有供应商 5%。他本人不太谈价格细节，说要拉采购经理一起看。",
        },
        {
          day: 6,
          title: "二轮：报价与账期",
          text: "发了报价单过去，陈总回复说整体价格可以，但希望账期从 30 天延到 60 天。他提到财务那边卡得紧，老板对现金流很敏感。我解释说 60 天需要走特批，能否先按 45 天过渡。他没有直接拒绝，只说「你先给个方案，我拿去跟他们商量」。另外他反复问了三次认证文件是否齐全，特别是 CE 和 RoHS。",
        },
        {
          day: 13,
          title: "样品确认与交期承诺",
          text: "样品寄到了，陈总说做工没问题，但包装上有个细节要改。交期方面他要求首批 25 天内到港，我们正常是 35 天。我提出可以先备半成品缩短到 28 天，他表示「差不多可以接受，但要走合同里写清楚，迟一天扣多少」。看得出来他们是吃过亏的，对违约条款特别在意。",
        },
        {
          day: 20,
          title: "卡在财务审批",
          // 这一轮是跟财务谈的，挂到周敏名下
          contactIndex: 1,
          text: "陈总说合同已经递上去了，卡在财务总监那边，理由是首次合作账期太长。他建议我们先做一单小批量试单，金额控制在 5 万美金以内，这样财务好批。他自己是倾向合作的，但反复强调「我一个人说了不算，得走流程」。问他大概多久，他说「快的话两周，慢的话一个月，我帮你盯着」。",
        },
        {
          day: 27,
          title: "试单敲定",
          text: "试单合同签了，4.2 万美金，45 天账期。陈总说这次能推下来是因为我们把 CE 认证和交期条款都写进去了，财务那边没话说。他提醒我，正式大货的单子还要再走一次审批，而且老板会亲自看，让我准备好产能证明和过往出口案例。最后他说了句「你们响应速度是我见过的供应商里最快的」，这句话我觉得是个信号。",
        },
      ],
    },
    {
      name: "林嘉怡",
      company: "Northbay Studio",
      title: "创始人",
      channel: "邮件",
      tags: ["重设计", "节奏快"],
      note: "温哥华的设计工作室，做 DTC 品牌，沟通全英文，回邮件很快。",
      contacts: [
        { name: "林嘉怡", title: "创始人", role: "拍板人", isPrimary: true },
        { name: "Mira Tan", title: "品牌运营", role: "使用者", isPrimary: false },
      ],
      records: [
        {
          day: 2,
          title: "初次视频会议：品牌调性",
          text: "和林嘉怡开了一个小时的视频会。她的工作室做 DTC 品牌包装，客户主要是北美中小品牌。她非常在意视觉一致性，反复展示他们过去的案例，强调「包装是品牌的第一句话」。对我们现有模板的评价是「functional but forgettable」，希望有更多定制空间。她说话很快，跳跃性强，经常一个问题没答完就跳到下一个。",
        },
        {
          day: 8,
          title: "打样方案讨论",
          contactIndex: 1,
          text: "发了两版打样方案。她几乎立刻回复，说第二版的字体处理更接近她想要的，但颜色偏冷，希望在 Pantone 上再调两个色。她提到预算不是最紧的约束，但「每一分钱都要看起来花在了设计上」。对我们的 MOQ 有点犹豫，说先做 500 件测试市场反应。",
        },
        {
          day: 15,
          title: "MOQ 与交期的拉扯",
          text: "MOQ 500 我们做不到，最低 1000。她有点不耐烦，说「那你们和别的工厂有什么区别」。我解释了小批量换线的成本，并提出可以第一批按 800 做、差价我们承担一半。她态度缓和了，说「ok that's fair」，但要求交期必须赶在 3 月底前，因为要配合一个展会。",
        },
        {
          day: 22,
          title: "设计稿定稿",
          text: "设计稿终于定稿，前后改了六轮。她说自己知道改得有点多，「I'm a bit of a perfectionist, sorry」。定稿后她主动问能不能介绍我们给她的另外两个客户，说我们的响应速度让她意外。付款方式她希望 50% 定金，剩下发货前付清。",
        },
        {
          day: 30,
          title: "首单生产与转介绍",
          text: "首单 800 件已经排产。林嘉怡把她的两个客户拉进了一个群，说「these guys are responsive」。她提到下一个系列可能要做环保材料，问我们有没有 FSC 认证的纸源。整体感觉她决策快、看重审美和响应速度，价格敏感度低于陈总，但对细节和承诺非常较真。",
        },
      ],
    },
    {
      name: "王建国",
      company: "恒达五金",
      title: "总经理",
      channel: "线下",
      tags: ["老派", "重关系"],
      note: "做了二十年五金，习惯线下见面谈，不喜欢微信长文字。",
      contacts: [
        { name: "王建国", title: "总经理", role: "拍板人", isPrimary: true },
        { name: "张丽", title: "财务", role: "把关人", isPrimary: false },
      ],
      records: [
        {
          day: 3,
          title: "工厂拜访：先看人再看货",
          text: "去恒达的工厂拜访，王总亲自带我们转了车间。他不太问价格，一直在问我们做了多少年、有没有出过质量事故、工人是不是自己招的。中午一起吃饭，聊了很多家常，他儿子在读大学。他说「做生意先做人，人靠谱事就靠谱」。全程没提订单的事。",
        },
        {
          day: 10,
          title: "第二次拜访：带样品",
          text: "带了样品过去，王总看得很仔细，用卡尺量了几个尺寸，说我们的公差控制比他现在的供应商好。他提到现在的供应商合作八年了，价格比我们低 3%，但最近两年交期越来越不稳。他说「不是不想换，是换了要担责任」。临走时他说下次把技术负责人一起叫上。",
        },
        {
          day: 18,
          title: "技术对接会",
          text: "技术负责人也来了，问了很多工艺细节，我们的工程师答得比较顺。王总全程没怎么说话，最后说了一句「技术上我看没问题，剩下的是生意上的事」。会后他单独留我聊了十分钟，问我能不能保证「出了质量问题你们认」。我说可以写进合同，他点点头。",
        },
        {
          day: 25,
          title: "价格谈判",
          contactIndex: 1,
          text: "谈到价格，王总说「你给我一个实在价，别绕」。我们降了 2%，他没有立刻答应，说「再想想」。后来他提到，如果我们能接受 90 天账期，他可以先给一个季度的量。这个账期对我们压力不小，但量确实诱人。",
        },
        {
          day: 33,
          title: "口头承诺与后续",
          text: "王总打电话来说「先做一批试试，做得好后面量都给你」。没有签正式合同，只说按老规矩来。我坚持要走个简单的采购确认单，他笑说「你们年轻人就是规矩多」，但还是同意了。感觉他决策其实很快，但要先把人看准；一旦认可，后面的事都好谈。",
        },
      ],
    },
  ];

  for (const scene of sceneBank) {
    const customer = await prisma.customer.create({
      data: {
        ownerId: user.id,
        name: scene.name,
        company: scene.company,
        title: scene.title,
        channel: scene.channel,
        tags: JSON.stringify(scene.tags),
        note: scene.note,
      },
    });

    // 先建联系人：客户必须至少有一位联系人
    const contacts = [];
    for (const contact of scene.contacts) {
      contacts.push(
        await prisma.contact.create({
          data: {
            ownerId: user.id,
            customerId: customer.id,
            name: contact.name,
            title: contact.title,
            role: contact.role,
            isPrimary: contact.isPrimary ?? false,
          },
        }),
      );
    }

    await prisma.customerProfile.create({
      data: {
        ownerId: user.id,
        customerId: customer.id,
        background: scene.note,
        decisionRole: scene.name === "王建国" ? "拍板人" : "影响者/需上报",
        rawDoc: scene.note,
      },
    });

    for (const record of scene.records) {
      const meetingAt = new Date();
      meetingAt.setDate(meetingAt.getDate() - (35 - record.day));

      // 三条主线记录用加长版（400-500 字），更接近真实纪要的密度
      const rawText = LONG_TEXTS[record.title] ?? record.text;

      await prisma.meetingRecord.create({
        data: {
          ownerId: user.id,
          customerId: customer.id,
          // contactIndex 只有少数记录有，统一兜底到主联系人
          contactId: contacts[(record as { contactIndex?: number }).contactIndex ?? 0]?.id ?? null,
          title: record.title,
          meetingAt,
          rawText,
          wordCount: rawText.length,
          sourceType: "text",
        },
      });
    }
  }

  const counts = {
    customers: await prisma.customer.count({ where: { ownerId: user.id } }),
    contacts: await prisma.contact.count({ where: { ownerId: user.id } }),
    records: await prisma.meetingRecord.count({ where: { ownerId: user.id } }),
  };

  console.log(
    `✅ seed 完成：${counts.customers} 家企业 / ${counts.contacts} 位联系人 / ${counts.records} 条谈参`,
  );
  console.log(`   登录：${email}`);
  console.log(
    fromEnv ? "   密码：取自环境变量 DEMO_PASSWORD" : `   密码（本次随机生成，请记下）：${password}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
