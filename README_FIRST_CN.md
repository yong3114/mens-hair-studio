# V2.3.5 Lead CRM Logic Rebuild

> 升级现有 V2.3.4 时，先运行 `supabase/06_V2_3_5_LEAD_CRM.sql`。

# Men's Hair Studio V2.3.4 — Leads CRM + Workflow Status

当前主流程：

Lead → Follow-up → Consultation → Signed / Follow Up / Lost → Client → Installation → Active Client → Maintenance

## 本版重点

- Leads 页面重新设计：整行点进去、清楚 Edit / Save、Next Follow-up、Last Contacted、Follow-up History。
- Consultation / Service Start 后不再“锁死”：误按 Start 可以安全 Return to booked 或 Cancel。
- Completed 仍然保护，避免 Payment / Stock / Deal 记录被随意破坏。

## 升级必须先 Run

`supabase/05_V2_3_4_LEADS_STATUS_FIX.sql`

成功看到：

`V2_3_4_LEADS_STATUS_OK`

然后覆盖项目、git add / commit / push。

完整步骤看：`V2.3.4_UPDATE_CN.md`

新建空库时，用空的 Supabase 项目，先确认 pgcrypto 已装在 extensions schema。依次执行 supabase 下的 01、03、04、05、06、07、08、23、24，再执行 02，最后按文件名顺序运行 migrations/。07 只用于空库，已有营业数据请按已应用迁移升级。员工、会员接送 WhatsApp 号码需单独配置。
