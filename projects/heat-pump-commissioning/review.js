const pages = [
  {
    id: 'gateway', node: '26710:2667', title: '扫码入口',
    description: '从设备二维码进入安装登记，先查看开始前的准备事项。',
    interaction: '点 Open in SolaXCloud 进入 SN 登记并自动带入示例序列号。也可以点 Commissioning in browser 进入同一套本地表单。'
  },
  {
    id: 'entry', node: '26711:4974', title: 'SN 登记',
    description: '核对自动带入的 SN，也可以手动输入或重新扫码。',
    interaction: '点 Register 开始登记。点扫描图标可体验二维码示例，识别后直接进入登记。点未提交卡片箭头看详情，点 History 看历史记录。'
  },
  {
    id: 'device', node: '26712:468', title: '设备与人员',
    description: '核对安装地点、设备资料和调试人员。灰色字段对应画板中的云端带入信息。',
    interaction: '点选择字段会从底部打开弹窗。将 Indoor unit included? 改为 No 并确认，内机型号、SN 及后续内机净距检查会收起。培训选择也会控制授权码字段，点 Next 进入系统配置。'
  },
  {
    id: 'system', node: '26712:7337', title: '系统配置',
    description: '登记实际启用的功能、分区和末端、缓冲水箱、附件与控制设备。',
    interaction: '确认分区数后显示对应数量的末端，每个分区独立选择，收起后重新展开会恢复之前的值。生活热水控制外置热水水箱选项。'
  },
  {
    id: 'site', node: '26712:8042', title: '现场检查',
    description: '按设备和系统配置显示适用检查，再补充电气、防冻、水量和制冷剂作业信息。',
    interaction: '选择电气留档方式后，表单切换到照片、报告编号或实测结果。选 Glycol 才会显示防冻液类型与浓度。'
  },
  {
    id: 'photos', node: '26716:141029', title: '照片凭证',
    description: '采集安装环境、水路和电气保护凭证，另有补充照片与备注。',
    interaction: '点添加位可选择拍照或上传，点缩略图可放大，点 × 可移除。原稿在必拍和可选区各出现一次 Electrical protection，可选区这项也带必填标识，归类待确认。'
  },
  {
    id: 'review', node: '26716:143149', title: '复核提交',
    description: '复核设备、地点和日期，核对待跟进事项，再填写工程师说明并确认。',
    interaction: '检查分母和待跟进清单随配置及填写结果更新。填写说明并勾选确认后，可模拟提交。原稿中的前页与本页设备型号仍需核对。',
    states: [
      { label: '复核页', note: '' },
      { label: '待跟进清单', node: '26720:363', note: '底部弹层汇总当前适用且待跟进的事项。点 Got it 或遮罩可回到复核页。' }
    ]
  },
  {
    id: 'history', node: '26712:34', title: '历史记录', branch: true,
    description: '从 SN 登记页右上角打开，可按设备名称或 SN 查找历史登记。',
    interaction: '搜索可筛选示例记录，点卡片箭头打开对应的登记详情。'
  },
  {
    id: 'record', node: '26727:314', title: '登记详情', branch: true,
    description: '查看从未提交或历史卡片打开的登记记录。',
    interaction: '用 Next、Last 或顶部步骤切看详情，左上角返回原入口。',
    states: [
      { label: '设备与人员', node: '26727:314', note: '查看记录中的安装地址、日期、设备与工程师信息。' },
      { label: '系统配置', node: '26727:566', note: '查看已记录的运行模式、分区与末端、设备和附件。' },
      { label: '现场检查', node: '26727:864', note: '查看该记录的正常／异常结果、处理说明和照片。' },
      { label: '照片凭证', node: '26727:1827', note: '点任意照片可查看大图。' },
      { label: '复核', node: '26727:2493', note: '查看记录摘要和待跟进清单。底部按钮返回打开这条记录的页面。' }
    ]
  }
];

const element = id => document.getElementById(id);
const preview = element('preview');
window.addEventListener('keydown', event => {
  if (event.key === 'Tab') document.documentElement.classList.add('keyboard-nav');
});
window.addEventListener('pointerdown', () => document.documentElement.classList.remove('keyboard-nav'), true);
const title = '热泵首次安装登记';
let current = { page: 'gateway', state: 0 };

document.title = title + ' · 设计评审';
element('project-title').textContent = title;
element('review-date').textContent = '交互演示';
element('flow-title').textContent = '从扫码到提交';
element('summary').textContent = '扫码示例、桌面拍照、暂存与提交均为模拟操作。登记详情使用示例数据，上传的照片仅在当前浏览器中预览。';

const sourceLink = document.createElement('a');
sourceLink.textContent = '项目说明';
sourceLink.href = '#summary';
element('resources').append(sourceLink);

function addButton(parent, label, current, callback, step) {
  const button = document.createElement('button');
  button.type = 'button';
  button.classList.toggle('active', current);
  button.setAttribute('aria-pressed', String(current));
  if (step && !step.branch) {
    const number = document.createElement('b');
    number.textContent = step.index + 1;
    button.append(number);
  }
  if (step?.branch) button.classList.add('branch');
  const caption = document.createElement('span');
  caption.textContent = step?.branch ? label + '（分支）' : label;
  button.append(caption);
  button.addEventListener('click', callback);
  parent.append(button);
}

function sendPage() {
  preview.contentWindow?.postMessage({ type: 'review:render', ...current }, '*');
}

function openReviewPage(id, state = 0, updatePreview = true) {
  const page = pages.find(item => item.id === id);
  if (!page) return;
  current = { page: id, state: page.states?.[state] ? state : 0 };
  const path = element('path');
  const focusedPath = path.contains(document.activeElement);
  const focusedState = element('states').contains(document.activeElement);
  const previousOffset = path.scrollLeft;
  path.replaceChildren();
  pages.forEach((item, index) => {
    addButton(path, item.title, item.id === id, () => openReviewPage(item.id), { ...item, index });
  });
  const activePath = path.querySelector('.active');
  if (focusedPath) activePath.focus({ preventScroll: true });
  path.scrollLeft = previousOffset;
  if (path.scrollWidth > path.clientWidth) {
    const bounds = path.getBoundingClientRect();
    const item = activePath.getBoundingClientRect();
    if (item.right > bounds.right) path.scrollLeft += item.right - bounds.right;
    if (item.left < bounds.left) path.scrollLeft -= bounds.left - item.left;
  }
  element('page-title').textContent = page.title;
  element('description').textContent = page.description;
  element('interaction').textContent = page.states?.[current.state].note || page.interaction;

  const states = element('states');
  states.replaceChildren();
  page.states?.forEach((item, index) => {
    addButton(states, item.label, index === current.state, () => openReviewPage(id, index));
  });
  if (focusedState) states.querySelector('.active')?.focus({ preventScroll: true });
  if (updatePreview) sendPage();
}

preview.addEventListener('load', sendPage);
window.addEventListener('message', event => {
  if (event.source !== preview.contentWindow) return;
  const message = event.data;
  if (message?.type === 'review:navigate') openReviewPage(message.page, message.state);
  if (message?.type === 'review:state') openReviewPage(message.page, message.state, false);
});

openReviewPage('gateway', 0, false);
preview.src = './screens/preview.html?v=7';
