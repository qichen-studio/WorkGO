export const STATUS = {
  new: { label: '待受理', tone: 'new' },
  accepted: { label: '已受理', tone: 'accepted' },
  processing: { label: '处理中', tone: 'processing' },
  resolved: { label: '已解决', tone: 'resolved' },
  closed: { label: '已关闭', tone: 'closed' },
};

export const STATUS_ORDER = ['new', 'accepted', 'processing', 'resolved', 'closed'];

// 工作步骤条：与工单状态（STATUS）相互独立的一套进度，共 8 个节点
export const WORK_STATUS = {
  pending: { label: '待受理', tone: 'work-pending' },
  to_confirm: { label: '待确认', tone: 'work-to_confirm' },
  confirmed: { label: '已确认', tone: 'work-confirmed' },
  making: { label: '制作中', tone: 'work-making' },
  to_deliver: { label: '待交付', tone: 'work-to_deliver' },
  delivered: { label: '已交付', tone: 'work-delivered' },
  completed: { label: '已完成', tone: 'work-completed' },
  closed: { label: '已关闭', tone: 'work-closed' },
};

export const WORK_ORDER = [
  'pending', 'to_confirm', 'confirmed', 'making',
  'to_deliver', 'delivered', 'completed', 'closed',
];

// 已交付之后不走普通流转：只能「交付打回」（回到待确认）或「交付通过」（直接进入已完成）
export const WORK_FLOW = {
  pending: ['to_confirm', 'closed'],
  to_confirm: ['confirmed', 'pending', 'closed'],
  confirmed: ['making', 'to_confirm', 'closed'],
  making: ['to_deliver', 'confirmed', 'closed'],
  to_deliver: ['delivered', 'making', 'closed'],
  delivered: [],
  completed: ['closed'],
  closed: ['pending'],
};

// 工单列表 / 统计里「待处理」的工作进度集合
export const WORK_OPEN = ['pending', 'to_confirm', 'confirmed', 'making', 'to_deliver'];

export const PRIORITY = {
  low: { label: '低', en: 'LOW' },
  normal: { label: '普通', en: 'NORMAL' },
  high: { label: '高', en: 'HIGH' },
  urgent: { label: '紧急', en: 'URGENT' },
};

export const ROLE = {
  admin: '管理员',
  user: '用户',
};

export const CATEGORY_EN = {
  网络: 'NETWORK',
  硬件: 'HARDWARE',
  软件: 'SOFTWARE',
  账号权限: 'ACCESS',
  其他: 'OTHER',
};

const pad = (n) => String(n).padStart(2, '0');

export function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const s = String(value).replace(' ', 'T');
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(value) {
  const d = parseDate(value);
  if (!d) return '—';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtShortDate(value) {
  const d = parseDate(value);
  if (!d) return '—';
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

export function timeAgo(value) {
  const d = parseDate(value);
  if (!d) return '—';
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`;
  return fmtShortDate(value);
}

export function fmtSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function fileExt(name) {
  const m = String(name || '').match(/\.([a-zA-Z0-9]{1,4})$/);
  return m ? m[1].toUpperCase() : 'FILE';
}
