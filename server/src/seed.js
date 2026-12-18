import bcrypt from 'bcryptjs';
import { pool, db } from './db.js';

const USERS = [
  { username: 'admin', password: 'Admin@2026', name: '秦墨', role: 'admin', email: 'admin@workgo.local' },
  { username: 'li', password: 'Agent@2026', name: '李工', role: 'user', email: 'li@workgo.local' },
  { username: 'wang', password: 'Agent@2026', name: '王工', role: 'user', email: 'wang@workgo.local' },
  { username: 'zhang', password: 'User@2026', name: '张小明', role: 'user', email: 'zhang@workgo.local' },
  { username: 'chen', password: 'User@2026', name: '陈静', role: 'user', email: 'chen@workgo.local' },
];

const mins = (h) => Math.max(1, Math.round(h * 60));

const TICKETS = [
  {
    title: 'VPN 连接后无法访问内网 GitLab',
    description:
      '在家办公通过 VPN 拨号成功，但打开 git.workgo.local 一直超时，ping 内网网关可以通，443 端口不通。\n\n已尝试：重连 VPN、切换移动网络、清 DNS 缓存，均无效。影响今天要发的版本合并。',
    category: '网络', priority: 'high', status: 'processing',
    reporter: 'zhang', assignee: 'li', age: 30,
    comments: [
      { by: 'li', body: '已确认是 VPN 网关到 GitLab 网段的路由缺失，正在补路由策略，预计 30 分钟内恢复。', at: 26 },
      { by: 'zhang', body: '收到，我先用手机热点试一下远程仓库镜像。', at: 25 },
    ],
  },
  {
    title: '新员工笔记本开机蓝屏',
    description: '入职第二天，ThinkPad T14 开机进入系统后约 2 分钟蓝屏，代码 IRQL_NOT_LESS_OR_EQUAL，重启后依旧。',
    category: '硬件', priority: 'urgent', status: 'accepted',
    reporter: 'chen', assignee: 'wang', age: 6,
    comments: [{ by: 'wang', body: '先别反复重启，我下午带 PE 盘过去做内存检测，顺便备份资料。', at: 4 }],
  },
  {
    title: '财务系统导出 Excel 报 500',
    description: '月度对账导出报表时提示「服务器内部错误」，换浏览器、换账号都一样，导出小数据量正常。',
    category: '软件', priority: 'normal', status: 'resolved',
    reporter: 'chen', assignee: 'li', age: 96, resolveAfter: 80,
    comments: [
      { by: 'li', body: '日志里是导出服务 OOM，已把导出改成流式写，并给容器加了 1G 内存上限。', at: 82 },
      { by: 'chen', body: '刚试了 12 万行导出，正常。谢谢。', at: 79 },
    ],
  },
  {
    title: '申请开通生产库只读账号',
    description: '需要排查线上订单对账差异，申请生产库（order 库）只读账号一个，使用期 7 天，账号名 zhang_ro。',
    category: '账号权限', priority: 'normal', status: 'new',
    reporter: 'zhang', assignee: null, age: 2,
    comments: [],
  },
  {
    title: '3F 会议室投屏黑屏',
    description: 'HDMI 接上后大屏无信号，会议室电视指示灯正常，换线无效。下午 3 点有客户会议。',
    category: '硬件', priority: 'low', status: 'closed',
    reporter: 'zhang', assignee: 'wang', age: 210, resolveAfter: 2, closeAfter: 4,
    comments: [{ by: 'wang', body: 'HDMI 分配器电源掉了，已重新插上并固定，会议前可正常使用。', at: 208 }],
  },
  {
    title: 'OA 附件上传超过 20MB 失败',
    description: '上传合同扫描件（约 35MB）时进度条卡在 100% 后提示失败，20MB 以内的文件正常。',
    category: '软件', priority: 'normal', status: 'processing',
    reporter: 'chen', assignee: 'li', age: 50,
    comments: [{ by: 'li', body: '网关 client_max_body_size 目前是 20m，我改成 100m 后需要滚动重启，约 5 分钟中断。', at: 20 }],
  },
  {
    title: '邮箱收不到外部邮件',
    description: '从昨天下午开始，gmail、outlook 发来的邮件都收不到，内部互发正常，垃圾箱也没有。',
    category: '网络', priority: 'high', status: 'resolved',
    reporter: 'chen', assignee: 'wang', age: 120, resolveAfter: 90,
    comments: [{ by: 'wang', body: '邮件网关的 RBL 误判，已把对方域名加入白名单并重新投递，历史邮件已补收。', at: 92 }],
  },
  {
    title: '打印机驱动安装失败',
    description: 'HP M405 驱动安装到 90% 报错 0x0000007e，重启后设备管理器里有黄色感叹号。',
    category: '硬件', priority: 'low', status: 'closed',
    reporter: 'zhang', assignee: 'li', age: 260, resolveAfter: 20, closeAfter: 24,
    comments: [{ by: 'li', body: '用通用 PCL6 驱动替代原厂驱动已恢复正常，原厂驱动与系统补丁冲突。', at: 240 }],
  },
  {
    title: '离职账号权限回收',
    description: '市场部李某某最后工作日为本月 20 日，请按流程回收 OA、邮箱、GitLab 权限，并保留邮箱 30 天转发。',
    category: '账号权限', priority: 'high', status: 'accepted',
    reporter: 'zhang', assignee: 'wang', age: 18,
    comments: [{ by: 'wang', body: '已创建回收任务单，20 号 18:00 执行，邮箱设置自动转发到部门公共邮箱。', at: 16 }],
  },
  {
    title: '内部 Wiki 搜索无结果',
    description: 'Confluence 搜索任意关键词都返回空，页面浏览正常。清理浏览器缓存无效。',
    category: '软件', priority: 'normal', status: 'new',
    reporter: 'chen', assignee: null, age: 9,
    comments: [],
  },
  {
    title: '办公网 Wi-Fi 频繁掉线',
    description: '5F 办公区 Wi-Fi 每隔十分钟左右断开一次，重连需要 20 秒，会议室尤其明显，多人反馈。',
    category: '网络', priority: 'urgent', status: 'processing',
    reporter: 'zhang', assignee: 'li', age: 40,
    comments: [
      { by: 'li', body: 'AP 信道被邻居办公区干扰，已切到 5G 高频段，正在观察 2 小时。', at: 30 },
      { by: 'zhang', body: '刚才又断了一次，大概 15 秒恢复。', at: 12 },
    ],
  },
  {
    title: 'ERP 登录提示密码错误',
    description: 'ERP 输入正确密码提示「用户名或密码错误」，昨天还能正常登录，没有改过密码。',
    category: '账号权限', priority: 'normal', status: 'closed',
    reporter: 'chen', assignee: 'wang', age: 300, resolveAfter: 3, closeAfter: 6,
    comments: [{ by: 'wang', body: '账号被安全策略锁定，已解锁并同步 AD 密码，可以正常登录了。', at: 297 }],
  },
  {
    title: '设计部需要 Adobe 授权',
    description: '设计部新增 2 名实习生，需要 Photoshop / Illustrator 临时授权 3 个月，预算已审批。',
    category: '软件', priority: 'low', status: 'new',
    reporter: 'zhang', assignee: null, age: 4,
    comments: [],
  },
  {
    title: '服务器磁盘使用率 92% 告警',
    description: '监控告警：app-prod-03 /data 分区使用率 92%，主要是日志目录增长，请处理并给出长期方案。',
    category: '其他', priority: 'urgent', status: 'resolved',
    reporter: 'chen', assignee: 'li', age: 70, resolveAfter: 24,
    comments: [
      { by: 'li', body: '已清理 14 天前日志释放 41G，logrotate 从每日改成 6 小时并开启压缩，使用率回落到 61%。', at: 46 },
      { by: 'chen', body: '监控已恢复绿色，麻烦下周复盘时补一份容量规划。', at: 40 },
    ],
  },
  {
    title: '门禁卡无法刷入 2F 电梯',
    description: '新办门禁卡可以刷大门，但 2F 电梯按键无反应，同部门同事的卡正常。',
    category: '其他', priority: 'normal', status: 'closed',
    reporter: 'zhang', assignee: 'wang', age: 330, resolveAfter: 24, closeAfter: 30,
    comments: [{ by: 'wang', body: '卡权限组没包含 2F，已补授权，刷卡测试通过。', at: 306 }],
  },
];

const STATUS_LABEL = {
  new: '待受理',
  accepted: '已受理',
  processing: '处理中',
  resolved: '已解决',
  closed: '已关闭',
};

const PRIORITY_LABEL = { low: '低', normal: '普通', high: '高', urgent: '紧急' };

export async function seed() {
  const [{ c }] = await db.query('SELECT COUNT(*) AS c FROM users');
  if (Number(c) > 0) {
    return { seeded: false, reason: 'users already exist' };
  }

  const ids = {};
  for (const u of USERS) {
    const hash = bcrypt.hashSync(u.password, 10);
    const res = await db.exec(
      'INSERT INTO users (username, password_hash, display_name, role, email, created_at) VALUES (?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 120 DAY))',
      [u.username, hash, u.name, u.role, u.email],
    );
    ids[u.username] = res.insertId;
  }

  for (const t of TICKETS) {
    const ageMin = mins(t.age);
    const updMin = mins(Math.max(t.age - 1, 0));
    const resMin = t.resolveAfter != null ? mins(t.age - t.resolveAfter) : null;
    const cloMin = t.closeAfter != null ? mins(t.age - t.closeAfter) : null;

    const params = [
      'pending', t.title, t.description, t.category, t.priority, t.status,
      ids[t.reporter], t.assignee ? ids[t.assignee] : null,
      ageMin, updMin,
    ];
    const exprs = ['DATE_SUB(NOW(), INTERVAL ? MINUTE)', 'DATE_SUB(NOW(), INTERVAL ? MINUTE)'];
    if (resMin != null) {
      exprs.push('DATE_SUB(NOW(), INTERVAL ? MINUTE)');
      params.push(resMin);
    } else {
      exprs.push('NULL');
    }
    if (cloMin != null) {
      exprs.push('DATE_SUB(NOW(), INTERVAL ? MINUTE)');
      params.push(cloMin);
    } else {
      exprs.push('NULL');
    }

    const ins = await db.exec(
      `INSERT INTO tickets
        (ticket_no, title, description, category, priority, status, reporter_id, assignee_id, created_at, updated_at, resolved_at, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${exprs.join(', ')})`,
      params,
    );
    const ticketId = ins.insertId;
    const ticketNo = `WO-${String(ticketId).padStart(6, '0')}`;
    await db.exec(
      'UPDATE tickets SET ticket_no = ?, updated_at = DATE_SUB(NOW(), INTERVAL ? MINUTE) WHERE id = ?',
      [ticketNo, updMin, ticketId],
    );

    await db.exec(
      'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))',
      [ticketId, ids[t.reporter], 'created', `工单由 ${USERS.find((u) => u.username === t.reporter).name} 创建`, ageMin],
    );
    if (t.assignee) {
      await db.exec(
        'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))',
        [ticketId, ids[t.assignee], 'assigned', `指派给 ${USERS.find((u) => u.username === t.assignee).name}`, updMin],
      );
    }
    if (t.status !== 'new') {
      const statusMin = resMin != null && cloMin == null ? resMin : (cloMin != null ? cloMin : updMin);
      await db.exec(
        'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))',
        [ticketId, ids[t.assignee || t.reporter], 'status', `状态变更为「${STATUS_LABEL[t.status]}」`, statusMin],
      );
    }

    for (const cm of t.comments) {
      const atMin = mins(cm.at);
      await db.exec(
        'INSERT INTO comments (ticket_id, user_id, body, is_internal, created_at) VALUES (?, ?, ?, 0, DATE_SUB(NOW(), INTERVAL ? MINUTE))',
        [ticketId, ids[cm.by], cm.body, atMin],
      );
      await db.exec(
        'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))',
        [ticketId, ids[cm.by], 'comment', '新增回复', atMin],
      );
    }
  }

  return { seeded: true, users: USERS.length, tickets: TICKETS.length };
}

// expose labels for reuse in routes
export { STATUS_LABEL, PRIORITY_LABEL };
