const sampleSN = 'DEMO-HP-00001';
const scanExampleSN = 'DEMO-HP-00002';
const sampleAddress = '12 Example Street, Demo City';
const yesNo = ['Yes', 'No'];
const emitterOptions = ['Underfloor', 'Radiators', 'Fan coils', 'Mixed / other'];
const freezeOptions = ['Glycol', 'Freeze valves and control protection', 'Control protection and insulation', 'Other approved strategy'];
const electricalEvidence = {
  'Photograph test evidence': {
    hint: 'Test report or readable instrument result',
    label: 'Additional note (optional)',
    placeholder: 'e.g. This report covers the supply circuit for this unit'
  },
  'Existing report reference': {
    hint: 'A reference that can locate the report',
    label: 'Report reference and location',
    placeholder: 'e.g. Electrical test report EIC-2026-014, retained in the project file'
  },
  'Enter actual test results': {
    hint: 'Test, reading, unit and assessment',
    label: 'Actual test results',
    placeholder: 'Enter the test, measured value and unit, tester, and assessment'
  }
};
const defaultEvidenceMethod = 'Photograph test evidence';
const screens = {
  gateway: [88, 660, 812],
  entry: [88, 779, 812],
  device: [142, 1421, 1569],
  system: [142, 1445, 1583],
  site: [142, 5152, 5290],
  photos: [142, 1828, 1966],
  review: [88, 958, 1096],
  history: [88, 779, 812]
};
const stepIds = ['device', 'system', 'site', 'photos'];
const stepNames = ['Device', 'System', 'Site', 'Photos'];
const previous = { entry: 'gateway', device: 'entry', system: 'device', site: 'system', photos: 'site', review: 'photos' };
const next = { device: 'system', system: 'site', site: 'photos', photos: 'review' };
const state = {
  fields: Object.create(null),
  selected: Object.create(null),
  checks: Object.create(null),
  photos: Object.create(null),
  scroll: Object.create(null),
  confirmed: true
};
const get = id => document.getElementById(id);
const app = get('app');
const header = get('screen-top');
const content = get('screen-body');
const footer = get('screen-bottom');
const scroll = get('screen-scroll');
const layer = get('layer');
let currentScrollKey = null;
let recordContext = { source: 'entry', index: 0 };
let restoreFocus = null;
let pickerTrigger = null;
let toastTimer;
let currentHelp = null;

function updateZoom() {
  document.documentElement.style.setProperty('--zoom', Math.min(1, document.documentElement.clientWidth / 375));
}
updateZoom();
window.addEventListener('resize', () => {
  updateZoom();
  closeHelp();
});
scroll.addEventListener('scroll', closeHelp);
document.addEventListener('pointerdown', event => {
  if (currentHelp && !currentHelp.trigger.contains(event.target)) closeHelp();
}, true);
window.addEventListener('keydown', event => {
  if (event.key === 'Tab') document.documentElement.classList.add('keyboard-nav');
});
window.addEventListener('pointerdown', () => document.documentElement.classList.remove('keyboard-nav'), true);

function navigation(page, stateIndex = 0) {
  if (parent === window) render(page, stateIndex);
  else parent.postMessage({ type: 'review:navigate', page, state: stateIndex }, '*');
}

function notifyReview(stateIndex) {
  if (parent !== window) parent.postMessage({ type: 'review:state', page: 'review', state: stateIndex }, '*');
}

function clearToast() {
  clearTimeout(toastTimer);
  get('toast').textContent = '';
}

function toast(message) {
  clearToast();
  const target = get('toast');
  target.textContent = message;
  toastTimer = setTimeout(() => { target.textContent = ''; }, 2800);
}

function artwork(parent, image, start, stop) {
  const region = document.createElement('div');
  region.className = 'slice';
  region.dataset.offset = start;
  region.style.height = (stop - start) + 'px';
  region.style.backgroundImage = 'url("../assets/' + image + '.png?v=2")';
  region.style.backgroundPosition = '0 ' + (-start) + 'px';
  parent.append(region);
  return region;
}

function place(region, node, x, y, width, height) {
  node.classList.add('control');
  Object.assign(node.style, {
    left: x + 'px', top: (y - Number(region.dataset.offset || 0)) + 'px',
    width: width + 'px', height: height + 'px'
  });
  region.append(node);
  return node;
}

function spot(region, label, rect, action) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'hotspot';
  node.setAttribute('aria-label', label);
  node.addEventListener('click', action);
  return place(region, node, ...rect);
}

function closeHelp() {
  if (!currentHelp) return;
  const { trigger, bubble } = currentHelp;
  trigger.setAttribute('aria-expanded', 'false');
  trigger.removeAttribute('aria-describedby');
  bubble.remove();
  currentHelp = null;
}

const fieldHelp = {
  "Equipment": "Locked fields come from the scanned SN or from the cloud and cannot be edited.",
  "Training authorisation code": "The code can stay empty. It does not mean authorised before verification.",
  "Heating / cooling zones": "Used to identify the emitters and controls for each zone.",
  "Hydraulic overview": "Photos added here carry forward to Photo Evidence.",
  "Supply cable cross-section": "Enter the cross-section of the installed supply cable. Check the model manual and local requirements for the specification.",
  "Estimated effective water volume": "Estimate the water available to circulate through the pipework and relevant components."
};

function help(region, fieldName, x, y) {
  const trigger = spot(region, 'About ' + fieldName, [x - 7, y - 7, 30, 30], () => {
    if (currentHelp?.trigger === trigger) {
      closeHelp();
      return;
    }
    closeHelp();
    const bubble = document.createElement('div');
    bubble.id = 'active-field-help';
    bubble.className = 'help-bubble';
    bubble.setAttribute('role', 'tooltip');
    bubble.textContent = fieldHelp[fieldName];
    document.body.append(bubble);
    currentHelp = { trigger, bubble };
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-describedby', bubble.id);

    const anchor = trigger.getBoundingClientRect();
    const screenWidth = document.documentElement.clientWidth;
    const scale = Math.min(1, screenWidth / 375);
    const left = (screenWidth - 343 * scale) / 2;
    const gap = 3 * scale;
    bubble.style.width = (343 * scale) + 'px';
    bubble.style.left = left + 'px';
    bubble.style.setProperty('--help-arrow-x', (anchor.left + anchor.width / 2 - left) + 'px');
    const above = anchor.top - gap - bubble.offsetHeight;
    bubble.classList.toggle('below', above < 0);
    bubble.style.top = (above < 0 ? anchor.bottom + gap : above) + 'px';
  });
  trigger.setAttribute('aria-expanded', 'false');
}

function field(region, key, label, rect, options = {}) {
  const node = document.createElement(options.area ? 'textarea' : 'input');
  node.className = 'field';
  node.setAttribute('aria-label', label);
  if (options.css) node.classList.add(options.css);
  node.placeholder = options.placeholder || '';
  if (options.area) {
    node.classList.add('area');
  } else {
    node.type = options.type || 'text';
    node.autocomplete = 'off';
  }
  node.value = state.fields[key] ?? options.value ?? '';
  const control = options.unit ? unitField(node, region, rect, options.unit) : place(region, node, ...rect);
  node.addEventListener('input', () => {
    state.fields[key] = node.value;
    options.change?.(node.value);
  });
  return control;
}

function unitField(node, region, rect, unit) {
  const [x, y, width, height] = rect;
  const wrapper = document.createElement('div');
  wrapper.className = 'unit-field';
  node.inputMode = 'decimal';
  node.setAttribute('aria-description', 'Unit: ' + unit);
  const display = document.createElement('span');
  display.className = 'unit-display';
  display.setAttribute('aria-hidden', 'true');
  const measure = document.createElement('span');
  measure.className = 'measure';
  display.append(measure, unit === '%' ? '%' : ' ' + unit);
  wrapper.append(display);
  function update() {
    const [integer, ...decimalParts] = node.value.replace(/[^0-9.,]/g, '').replaceAll(',', '.').split('.');
    const cleanValue = decimalParts.length ? integer + '.' + decimalParts.join('') : integer;
    if (node.value !== cleanValue) node.value = cleanValue;
    measure.textContent = cleanValue;
    display.hidden = !/[0-9]/.test(cleanValue);
  }
  update();
  node.addEventListener('input', update);
  place(region, wrapper, x, y, width, height);
  return place(wrapper, node, 0, 0, width, height);
}

function pickerField(region, key, label, top, options) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'picker-trigger';
  node.setAttribute('aria-label', label);
  node.setAttribute('aria-haspopup', 'dialog');
  node.setAttribute('aria-expanded', 'false');
  const caption = document.createElement('span');
  caption.className = 'picker-value';
  caption.setAttribute('aria-hidden', 'true');
  node.append(caption);

  function display(value) {
    node.value = value;
    const text = (options.format?.(value) ?? value) || options.placeholder;
    caption.textContent = text;
    caption.classList.toggle('placeholder', !value);
    node.setAttribute('aria-description', text);
  }

  display(state.fields[key] ?? options.value ?? '');
  node.addEventListener('click', () => {
    node.setAttribute('aria-expanded', 'true');
    options.open(label, node.value, value => {
      state.fields[key] = value;
      display(value);
      options.change?.(value);
    }, node);
  });
  return place(region, node, 16, top - 32, 343, 58);
}

function valueField(region, key, label, top, options = {}) {
  if (options.values) {
    return pickerField(region, key, label, top, {
      ...options,
      open: (title, value, commit, trigger) => showChoicePicker(title, options.values, value, commit, trigger, options.hints)
    });
  }
  return field(region, key, label, [28, top - 3, 319, 27], options);
}

function dateField(region, key, label, top, value) {
  return pickerField(region, key, label, top, {
    value,
    format: date => date.replaceAll('-', '/'),
    open: showDatePicker
  });
}

function pill(region, label, rect, enabled, toggle, css = '') {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'pill ' + css;
  node.textContent = label;
  node.setAttribute('aria-label', label);
  node.setAttribute('aria-pressed', String(enabled));
  node.addEventListener('click', toggle);
  return place(region, node, ...rect);
}

function optionGroup(region, items, changed) {
  items.forEach(([key, label, x, y, defaultValue]) => {
    state.selected[key] ??= defaultValue;
    const node = pill(region, label, [x, y, 154, 36], state.selected[key], () => {
      state.selected[key] = !state.selected[key];
      node.setAttribute('aria-pressed', String(state.selected[key]));
      changed?.(key, state.selected[key]);
    });
  });
}

function checkbox(region, label, rect, value, change) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'check';
  button.setAttribute('role', 'checkbox');
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-checked', String(value));
  button.textContent = '✓';
  button.addEventListener('click', () => {
    const checked = button.getAttribute('aria-checked') !== 'true';
    button.setAttribute('aria-checked', String(checked));
    change(checked);
  });
  return place(region, button, ...rect);
}

function closeSheet({ notify = false, focus = true } = {}) {
  if (!layer.firstChild) return;
  const isFollowUp = layer.dataset.kind === 'follow-up';
  layer.replaceChildren();
  delete layer.dataset.kind;
  app.inert = false;
  pickerTrigger?.setAttribute('aria-expanded', 'false');
  pickerTrigger = null;
  if (focus && restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
  restoreFocus = null;
  if (notify && isFollowUp) notifyReview(0);
}

function createSheet(label, kind, surface = 'dynamic') {
  clearToast();
  closeHelp();
  if (layer.firstChild) closeSheet({ focus: false });
  restoreFocus = document.activeElement;
  app.inert = true;
  layer.dataset.kind = kind;
  const shade = document.createElement('div');
  shade.className = surface === 'picker' ? 'shade picker-shade' : 'shade';
  const scrim = document.createElement('button');
  scrim.type = 'button';
  scrim.className = 'scrim';
  scrim.tabIndex = -1;
  scrim.setAttribute('aria-label', 'Close dialog');
  scrim.addEventListener('click', () => closeSheet({ notify: true }));
  const sheet = document.createElement('section');
  sheet.className = 'sheet ' + surface;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', label);
  shade.append(scrim, sheet);
  layer.append(shade);
  return sheet;
}

function pickerButton(label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

function buildPicker(title, getValue, commit, trigger) {
  const sheet = createSheet(title, 'picker', 'picker');
  pickerTrigger = trigger;
  restoreFocus = trigger;
  const heading = document.createElement('h2');
  heading.textContent = title;
  const choices = document.createElement('div');
  choices.className = 'picker-options';
  const footer = document.createElement('div');
  footer.className = 'picker-footer';
  const actions = document.createElement('div');
  actions.className = 'picker-actions';
  const cancel = pickerButton('Cancel', () => closeSheet());
  const confirm = pickerButton('Confirm', () => {
    const value = getValue();
    closeSheet();
    commit(value);
  });
  const safeArea = document.createElement('div');
  safeArea.className = 'picker-indicator';
  safeArea.setAttribute('aria-hidden', 'true');
  actions.append(cancel, confirm);
  footer.append(actions, safeArea);
  sheet.append(heading, choices, footer);
  sheet.tabIndex = -1;
  sheet.focus({ preventScroll: true });
  return { choices, confirm };
}

function showChoicePicker(title, values, currentValue, commit, trigger, hints) {
  let picked = values.indexOf(currentValue);
  const { choices, confirm } = buildPicker(title, () => values[picked], commit, trigger);
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', title + ' options');
  const buttons = values.map((value, index) => {
    const option = pickerButton(value, () => choose(index));
    option.className = 'picker-option';
    option.setAttribute('role', 'radio');
    if (hints?.[value]) {
      const text = document.createElement('span');
      text.textContent = value;
      const hint = document.createElement('small');
      hint.textContent = hints[value];
      text.append(hint);
      option.replaceChildren(text);
      option.setAttribute('aria-label', value);
      option.setAttribute('aria-description', hints[value]);
    }
    const marker = document.createElement('span');
    marker.className = 'picker-marker';
    marker.setAttribute('aria-hidden', 'true');
    marker.textContent = '✓';
    option.append(marker);
    choices.append(option);
    return option;
  });

  function choose(index, focus = false) {
    picked = index;
    confirm.disabled = picked < 0;
    buttons.forEach((button, position) => {
      button.tabIndex = position === Math.max(0, picked) ? 0 : -1;
      button.setAttribute('aria-checked', String(position === picked));
    });
    if (focus) buttons[picked].focus();
  }

  choices.addEventListener('keydown', event => {
    const steps = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(event.key in steps)) return;
    const index = buttons.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    choose((index + steps[event.key] + buttons.length) % buttons.length, true);
  });
  choose(picked);
}

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' });

function showDatePicker(title, currentValue, commit, trigger) {
  let picked = currentValue;
  const displayedMonth = new Date(currentValue + 'T00:00:00Z');
  displayedMonth.setUTCDate(1);
  const { choices } = buildPicker(title, () => picked, commit, trigger);
  choices.classList.add('date-panel');
  const navigation = document.createElement('div');
  navigation.className = 'date-navigation';
  const monthTitle = document.createElement('strong');
  monthTitle.setAttribute('aria-live', 'polite');
  const stepMonth = (text, label, delta) => {
    const button = pickerButton(text, () => {
      displayedMonth.setUTCMonth(displayedMonth.getUTCMonth() + delta);
      showMonth();
    });
    button.setAttribute('aria-label', label);
    return button;
  };
  navigation.append(stepMonth('‹', 'Previous month', -1), monthTitle, stepMonth('›', 'Next month', 1));
  const calendar = document.createElement('div');
  calendar.className = 'date-grid';
  choices.append(navigation, calendar);

  function showMonth() {
    const year = displayedMonth.getUTCFullYear();
    const month = displayedMonth.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    monthTitle.textContent = monthFormatter.format(displayedMonth);
    calendar.replaceChildren();
    for (const day of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']) {
      const weekday = document.createElement('span');
      weekday.className = 'weekday';
      weekday.textContent = day;
      calendar.append(weekday);
    }
    for (let i = 0; i < (displayedMonth.getUTCDay() + 6) % 7; i++) {
      calendar.append(document.createElement('span'));
    }
    const days = [];
    for (let day = 1; day <= lastDay; day++) {
      const date = new Date(Date.UTC(year, month, day));
      const value = date.toISOString().slice(0, 10);
      const option = pickerButton(day, () => {
        picked = value;
        for (const button of days) button.setAttribute('aria-pressed', String(button.value === value));
        moveFocus(day, false);
      });
      option.value = value;
      option.setAttribute('aria-label', dayFormatter.format(date));
      option.setAttribute('aria-pressed', String(value === picked));
      option.addEventListener('keydown', event => {
        const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
        if (!(event.key in offsets)) return;
        event.preventDefault();
        moveFocus(Math.min(lastDay, Math.max(1, day + offsets[event.key])), true);
      });
      days.push(option);
      calendar.append(option);
    }

    function moveFocus(day, focus) {
      days.forEach((option, index) => { option.tabIndex = index === day - 1 ? 0 : -1; });
      if (focus) days[day - 1].focus();
    }

    const selectedDay = days.findIndex(option => option.value === picked);
    moveFocus(Math.max(1, selectedDay + 1), false);
  }

  showMonth();
}

function showDialog(title, body, actions = [{ label: 'Got it' }], photoUrl = '') {
  const sheet = createSheet(title, 'generic');
  const heading = document.createElement('h2');
  heading.textContent = title;
  const text = document.createElement('p');
  text.textContent = body;
  sheet.append(heading);
  if (body) sheet.append(text);
  if (photoUrl) {
    const image = new Image();
    image.className = 'large-photo';
    image.src = photoUrl;
    image.alt = title;
    sheet.append(image);
  }
  actions.forEach(({ label, action, primary }) => {
    const button = document.createElement('button');
    button.className = 'dialog-action' + (primary ? ' primary' : '');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      closeSheet();
      action?.();
    });
    sheet.append(button);
  });
  sheet.querySelector('button').focus({ preventScroll: true });
}

function showFollowUp(sendState = false, storedItems) {
  if (layer.dataset.kind === 'follow-up') return;
  const kind = storedItems ? 'record-follow-up' : 'follow-up';
  const sheet = createSheet('View items needing follow-up', kind, 'from-art');
  sheet.classList.add('follow-up-live');
  artwork(sheet, 'follow-up', 226, 286);
  const list = document.createElement('ul');
  list.className = 'follow-up-items';
  const items = storedItems ?? followUpItems();
  if (items.length) {
    for (const name of items) {
      const item = document.createElement('li');
      item.textContent = name;
      list.append(item);
    }
  } else {
    const item = document.createElement('li');
    item.className = 'complete';
    item.textContent = 'No items need follow-up.';
    list.append(item);
  }
  sheet.append(list);
  const bottom = artwork(sheet, 'follow-up', 710, 812);
  const button = spot(bottom, 'Got it', [16, 722, 343, 52], () => closeSheet({ notify: true }));
  button.focus({ preventScroll: true });
  if (sendState) notifyReview(1);
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && currentHelp) {
    event.preventDefault();
    closeHelp();
  }
  if (!layer.firstChild) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeSheet({ notify: true });
  }
  if (event.key === 'Tab') {
    const buttons = [...layer.querySelectorAll('.sheet button:not(:disabled):not([tabindex="-1"])')];
    if (!buttons.length) return;
    const boundary = event.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === boundary || (event.shiftKey && document.activeElement === layer.querySelector('.sheet'))) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  }
});

function saveDraft() {
  toast('Draft saved for this preview');
}

function registerSerial(serial) {
  state.fields['registration-sn'] = serial;
  state.fields.sn = serial;
  navigation('device');
}

function showScanExample() {
  const sheet = createSheet('Scan heat pump QR code', 'scan', 'scan-example');
  const heading = document.createElement('h2');
  heading.textContent = 'Scan heat pump QR code';
  const instructions = document.createElement('p');
  instructions.textContent = 'Scan the QR code on the outdoor unit nameplate.';
  const frame = document.createElement('div');
  frame.className = 'scan-frame';
  const qr = new Image();
  qr.src = '../assets/scan-example.png';
  qr.alt = 'Example QR for ' + scanExampleSN;
  frame.append(qr);
  const caption = document.createElement('p');
  caption.className = 'scan-result';
  caption.textContent = 'Sample SN · ' + scanExampleSN;
  const scan = pickerButton('Scan sample QR', () => {
    closeSheet();
    registerSerial(scanExampleSN);
  });
  scan.className = 'dialog-action primary';
  const cancel = pickerButton('Cancel', () => closeSheet());
  cancel.className = 'dialog-action';
  sheet.append(heading, instructions, frame, caption, scan, cancel);
  sheet.tabIndex = -1;
  sheet.focus({ preventScroll: true });
}

function openRecord(source, index = 0) {
  recordContext = { source, index };
  navigation('record');
}

function mountEntry(region) {
  const input = field(region, 'registration-sn', 'Heat pump serial number', [36, 247, 274, 40], {
    placeholder: 'Please Enter', css: 'entry'
  });
  const start = () => {
    const serial = input.value.trim();
    if (serial) {
      registerSerial(serial);
    } else {
      toast('Enter an SN or use the scan icon for a sample');
      input.focus();
    }
  };
  input.addEventListener('keydown', event => { if (event.key === 'Enter') start(); });
  spot(region, 'Scan heat pump QR code', [310, 239, 49, 56], showScanExample);
  spot(region, 'Where is the QR code?', [187, 297, 172, 36], () => {
    showDialog('Where is the QR code?', 'Look for the QR code on the outdoor unit nameplate.', [
      { label: 'Try a sample scan', primary: true, action: showScanExample },
      { label: 'Cancel' }
    ]);
  });
  spot(region, 'Register', [16, 349, 343, 52], start);
  spot(region, 'View unsubmitted record details', [16, 451, 343, 117], () => openRecord('entry'));
}

function mountHistory(region) {
  const rows = [160, 314.5, 469, 623.5].map((top, index) => {
    return spot(region, 'Open history record ' + (index + 1), [16, top, 343, 146.5], () => openRecord('history', index));
  });
  const mask = document.createElement('div');
  mask.className = 'block-message';
  mask.textContent = 'No matching records.';
  mask.hidden = true;
  place(region, mask, 0, 152, 375, 626);
  const filter = value => {
    const searchable = ('Heat Pump-A02 ' + sampleSN).toLowerCase();
    const matches = searchable.includes(value.trim().toLowerCase());
    rows.forEach(row => { row.hidden = !matches; });
    mask.hidden = matches;
  };
  const input = field(region, 'history-query', 'Search device name / SN', [56, 102, 287, 31], {
    placeholder: 'Search device name / SN', css: 'search', change: filter
  });
  filter(input.value);
}

function mountDevice() {
  const basic = artwork(content, 'device', 142, 765);
  const indoor = artwork(content, 'device', 765, 913);
  const engineer = artwork(content, 'device', 913, 1337);
  const authorization = artwork(content, 'device', 1337, 1411);
  artwork(content, 'device', 1411, 1421);
  valueField(basic, 'address', 'Installation address', 315, { value: sampleAddress });
  dateField(basic, 'installation-date', 'Installation date', 389, '2026-10-01');
  dateField(basic, 'commissioning-date', 'Commissioning date', 463, '2026-11-01');
  help(basic, 'Equipment', 96, 517);
  if (state.fields.sn && state.fields.sn !== sampleSN) {
    readout(basic, 28, 660, 319, 26, state.fields.sn, true);
  }
  const indoorSelect = valueField(basic, 'indoor', 'Indoor unit included?', 737, {
    value: 'Yes', values: yesNo, change: value => { indoor.hidden = value === 'No'; }
  });
  indoor.hidden = indoorSelect.value === 'No';
  valueField(indoor, 'indoor-model', 'Indoor unit model', 811, { value: 'STN1-C02' });
  field(indoor, 'indoor-sn', 'Indoor unit SN', [28, 882, 287, 27], { value: 'DEMO-INDOOR-001' });
  spot(indoor, 'Scan sample indoor unit SN', [318, 875, 36, 38], () => {
    state.fields['indoor-sn'] = 'DEMO-INDOOR-001';
    indoor.querySelector('input:last-of-type').value = state.fields['indoor-sn'];
    toast('Sample indoor unit SN inserted');
  });
  valueField(engineer, 'phone', 'Contact phone', 1087, { value: '+1 202 555 0142', type: 'tel' });
  valueField(engineer, 'company', 'Company name', 1161, { value: 'Demo Installation Company' });
  valueField(engineer, 'email', 'Email', 1235, { value: 'installer@example.com', type: 'email' });
  const training = valueField(engineer, 'training', 'SolaX training completed?', 1309, {
    value: 'Yes', values: yesNo, change: value => { authorization.hidden = value === 'No'; }
  });
  authorization.hidden = training.value === 'No';
  valueField(authorization, 'training-code', 'Training authorisation code', 1383, { placeholder: 'Please Enter' });
  help(authorization, 'Training authorisation code', 240, 1357);
}

function linkedPicker(parent, key, label, options) {
  const row = document.createElement('div');
  row.className = 'linked-picker-row';
  const text = document.createElement('span');
  text.className = 'linked-picker-label';
  text.textContent = label;
  row.append(text);
  parent.append(row);
  valueField(row, key, label, 47, options);
  return row;
}

function mountSystem() {
  const modes = artwork(content, 'system', 142, 521);
  const zoneStarts = [521, 595, 669];
  const defaultEmitters = ['Underfloor', 'Radiators', 'Fan coils'];
  const zones = zoneStarts.map((start, index) => {
    const region = artwork(content, 'system', start, start + 74);
    valueField(region, 'zone-' + index, 'Zone ' + (index + 1) + ' emitter', start + 46, {
      value: defaultEmitters[index], values: emitterOptions
    });
    return region;
  });
  const buffer = artwork(content, 'system', 743, 869);
  const volume = artwork(content, 'system', 869, 943);
  const cylinder = linkedPicker(content, 'external-dhw', 'External DHW cylinder', {
    value: 'No', values: yesNo
  });
  const accessories = artwork(content, 'system', 943, 1445);

  optionGroup(modes, [
    ['heating', 'Heating', 28, 303, true],
    ['cooling', 'Cooling', 193, 303, false],
    ['hot-water', 'Domestic hot water', 28, 351, true]
  ], (key, selected) => {
    if (key === 'hot-water') cylinder.hidden = !selected;
  });
  cylinder.hidden = !state.selected['hot-water'];
  const updateZones = value => zones.forEach((region, index) => { region.hidden = index >= parseInt(value, 10); });
  const zoneSelect = valueField(modes, 'zones', 'Heating / cooling zones', 493, {
    value: '3 zones', values: ['1 zone', '2 zones', '3 zones'], change: updateZones
  });
  updateZones(zoneSelect.value);
  help(modes, 'Heating / cooling zones', 212, 467);

  const bufferSelect = valueField(buffer, 'buffer', 'Buffer tank', 841, {
    value: 'Yes', values: yesNo, change: value => { volume.hidden = value === 'No'; }
  });
  volume.hidden = bufferSelect.value === 'No';
  valueField(volume, 'buffer-volume', 'Buffer tank volume', 915, { value: '100', unit: 'L' });
  optionGroup(accessories, [
    ['pump-accessory', 'External circulation pump', 28, 1049, true],
    ['valve-accessory', 'External 3-way valve', 193, 1049, false],
    ['room-thermostat', 'Room thermostat', 28, 1097, true],
    ['mixing-valve', 'Mixing valve', 193, 1097, false],
    ['tank-heater', 'Tank heater', 28, 1145, false],
    ['heat-source', 'External heat source', 193, 1145, true],
    ['grid-signal', 'Smart Grid signal', 28, 1193, true],
    ['gateway', 'Internet gateway', 193, 1193, false]
  ]);
  help(accessories, 'Hydraulic overview', 179, 1309);
  photo(accessories, 'hydraulic-photo', 'Hydraulic overview', 1357, { initial: false, addLabelY: 1330 });
}

const siteChecks = [
  ['Outdoor clearances', 269, 371, 515, 553, true, false],
  ['Indoor service clearances', 561, 663, 715, 843, false, true],
  ['Outdoor safety zone', 851, 953, 1005, 1043, false, false],
  ['Breaker, RCD and cabling', 1085, 1187, 1331, 1369, true, false],
  ['Protective earthing', 1377, 1459, 1511, 1639, false, true],
  ['Terminations and external loads', 1647, 1729, 1781, 1819, false, false],
  ['System flushed', 1861, 1943, 2087, 2125, true, false],
  ['Filters installed and checked', 2133, 2215, 2267, 2395, false, true],
  ['Hydraulic circuit checked for leaks', 2403, 2485, 2537, 2575, false, false],
  ['System purged', 2583, 2665, 2717, 2755, false, false],
  ['Pump operation and circulation', 2763, 2845, 2897, 2935, false, false],
  ['Flow protection function', 2943, 3045, 3097, 3135, false, false],
  ['Freeze strategy and outdoor pipes', 3177, 3279, 3423, 3461, true, false],
  ['Water quality and treatment', 3469, 3571, 3623, 3751, false, true]
];

const linkedChecks = [
  {
    key: 'dhw-valve',
    label: 'DHW pressure-reducing valve',
    hint: 'Check the valve if fitted.',
    after: 11,
    applies: () => state.selected['hot-water'] !== false && state.fields['external-dhw'] === 'Yes',
    allowNa: true
  },
  {
    key: 'tank-heater-check',
    label: 'Tank heater condition',
    hint: 'Confirm the condition of the installed tank heater.',
    after: 11,
    applies: () => state.selected['tank-heater'] === true
  },
  {
    key: 'refrigerant-qualification',
    label: 'Refrigerant work qualification',
    hint: 'Confirm that the personnel are qualified for the work performed.',
    after: 13,
    applies: () => state.fields.refrigerant !== 'No'
  }
];

function siteCheckApplies(index) {
  return index !== 1 || state.fields.indoor !== 'No';
}

function applicableChecks() {
  const checks = [];
  siteChecks.forEach(([label, , , , defaultAbnormal], index) => {
    const key = 'site-check-' + index;
    if (siteCheckApplies(index)) checks.push({ label, result: state.checks[key] ?? defaultAbnormal });
    for (const linked of linkedChecks) {
      if (linked.after === index && linked.applies()) checks.push({ label: linked.label, result: state.checks[linked.key] });
    }
  });
  return checks;
}

function checkPassed({ result }) {
  return result === false || result === 'na';
}

function mountLinkedCheck({ key, label, hint, allowNa, applies }) {
  const card = document.createElement('section');
  card.className = 'linked-check';
  card.hidden = !applies();
  const heading = document.createElement('h3');
  heading.textContent = label;
  const description = document.createElement('p');
  description.textContent = hint;
  const choices = document.createElement('div');
  choices.className = 'linked-check-choices';
  const options = [
    ['Normal', false, 'normal'],
    ['Abnormal', true, 'abnormal']
  ];
  if (allowNa) options.push(['N/A', 'na', 'na']);
  const buttons = options.map(([title, value, css]) => {
    const control = pickerButton(title, () => {
      state.checks[key] = value;
      update();
    });
    control.className = 'pill choice ' + css;
    control.setAttribute('aria-label', label + ' — ' + title);
    choices.append(control);
    return control;
  });

  const note = document.createElement('textarea');
  note.className = 'control field area linked-check-note';
  note.placeholder = 'Describe the issue and planned action';
  note.setAttribute('aria-label', label + ' — issue and action');
  note.value = state.fields[key + '-note'] ?? '';
  note.addEventListener('input', () => { state.fields[key + '-note'] = note.value; });
  const photoLabel = document.createElement('div');
  photoLabel.className = 'linked-check-photo-label';
  photoLabel.textContent = 'Take a photo (optional)';
  const attachment = document.createElement('div');
  attachment.className = 'linked-check-attachment';
  card.append(heading, description, choices, note, photoLabel, attachment);
  content.append(card);
  mountPhoto(key + '-photo', label, attachment, 4, 4, [
    [photoLabel, 'Add photo for ' + label, [0, 0, 225, 28]]
  ], { expandable: true });

  function update() {
    const value = state.checks[key];
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(value === options[index][1])));
    note.hidden = value !== true;
  }
  update();
  return card;
}

function dynamicNote(parent, key, label) {
  const region = document.createElement('div');
  region.className = 'inline-note';
  parent.append(region);
  field(region, key, label, [28, 12, 319, 68], { area: true, placeholder: '异常及处理计划' });
  return region;
}

function mountSiteCheck([label, start, choiceY, photoY, end, abnormal, initialPhoto], index) {
  const key = 'site-check-' + index;
  state.checks[key] ??= abnormal;
  const split = choiceY + 40;
  const upper = artwork(content, 'site', start, split);
  const note = dynamicNote(content, key + '-note', label + ' — issue and action');
  note.hidden = !state.checks[key];
  const photoStart = abnormal ? split + 92 : split;
  const lower = artwork(content, 'site', photoStart, initialPhoto ? end : end - 12);
  const set = abnormal => {
    state.checks[key] = abnormal;
    normalButton.setAttribute('aria-pressed', String(!abnormal));
    abnormalButton.setAttribute('aria-pressed', String(abnormal));
    note.hidden = !abnormal;
  };
  const normalButton = pill(upper, 'Normal', [28, choiceY, 154, 36], !state.checks[key], () => set(false), 'choice normal');
  const abnormalButton = pill(upper, 'Abnormal', [193, choiceY, 154, 36], state.checks[key], () => set(true), 'choice abnormal');
  normalButton.setAttribute('aria-label', label + ' — Normal');
  abnormalButton.setAttribute('aria-label', label + ' — Abnormal');
  if (initialPhoto) {
    photo(lower, key + '-photo', label, photoY + 36, { initial: true, addLabelY: photoY });
  } else {
    const attachment = document.createElement('div');
    attachment.className = 'new-photo-row';
    content.append(attachment);
    mountPhoto(key + '-photo', label, attachment, 28, 4, [
      [lower, 'Add photo for ' + label, [28, photoY - 4, 220, 29]]
    ], { expandable: true });
    artwork(content, 'site', end - 12, end);
  }
}

function mountSite() {
  let start = 142;
  const linkedCards = new Map();
  siteChecks.forEach((check, index) => {
    if (siteCheckApplies(index)) {
      artwork(content, 'site', start, check[1]);
      mountSiteCheck(check, index);
    }
    for (const linked of linkedChecks) {
      if (linked.after === index) linkedCards.set(linked.key, mountLinkedCheck(linked));
    }
    start = check[4];
  });
  const electrical = artwork(content, 'site', start, 4272);
  const evidenceNotes = artwork(content, 'site', 4272, 4398);
  const evidencePhotos = artwork(content, 'site', 4398, 4520);
  const water = artwork(content, 'site', 4520, 4772);
  const glycol = artwork(content, 'site', 4772, 4920);
  const work = artwork(content, 'site', 4920, 5068);
  const reference = artwork(content, 'site', 5068, 5142);
  artwork(content, 'site', 5142, 5152);
  valueField(electrical, 'phase', 'Supply phase', 3839, { values: ['Single phase', 'Three phase'], placeholder: 'Select phase' });
  valueField(electrical, 'cable', 'Supply cable cross-section', 3913, { value: '4', unit: 'mm²' });
  help(electrical, 'Supply cable cross-section', 240, 3887);
  valueField(electrical, 'breaker', 'Circuit breaker rating', 3987, { value: '4', unit: 'A' });
  valueField(electrical, 'rcd', 'RCD type', 4061, { value: 'Type A', values: ['Type A', 'Type B', 'Other / per manual'] });
  checkbox(electrical, 'Electrical values verified on site', [28, 4109, 16, 16], state.selected.electrical ?? true, checked => { state.selected.electrical = checked; });
  const noteLabel = document.createElement('label');
  noteLabel.className = 'evidence-note-label';
  place(evidenceNotes, noteLabel, 28, 4280, 319, 28);
  const note = field(evidenceNotes, 'electrical-notes', '', [28, 4310, 319, 76], { area: true });
  note.id = 'electrical-evidence-note';
  noteLabel.htmlFor = note.id;
  const evidencePhotoLabel = document.createElement('span');
  evidencePhotoLabel.className = 'evidence-photo-label';
  place(evidencePhotos, evidencePhotoLabel, 53, 4398, 270, 28);
  const updateEvidence = method => {
    const detail = electricalEvidence[method];
    noteLabel.textContent = detail.label;
    note.setAttribute('aria-label', detail.label);
    note.required = method !== defaultEvidenceMethod;
    noteLabel.classList.toggle('required', note.required);
    note.placeholder = detail.placeholder;
    evidencePhotos.hidden = method === 'Existing report reference';
    evidencePhotoLabel.textContent = method === defaultEvidenceMethod
      ? 'Take / upload test evidence' : 'Attach a photo (optional)';
  };
  const method = valueField(electrical, 'electrical-evidence-method', 'How will you record the electrical tests?', 4237, {
    value: defaultEvidenceMethod,
    values: Object.keys(electricalEvidence),
    hints: Object.fromEntries(Object.entries(electricalEvidence).map(([value, detail]) => [value, detail.hint])),
    change: updateEvidence
  });
  updateEvidence(method.value);
  photo(evidencePhotos, 'electrical', 'Electrical test evidence', 4438, {
    initial: true,
    addLabelY: 4402
  });
  valueField(water, 'water-volume', 'Estimated effective water volume', 4618, { placeholder: 'Please Enter', unit: 'L' });
  help(water, 'Estimated effective water volume', 299, 4592);
  const antifreeze = valueField(water, 'freeze', 'Freeze protection', 4744, {
    value: 'Glycol', values: freezeOptions, change: value => { glycol.hidden = value !== 'Glycol'; }
  });
  glycol.hidden = antifreeze.value !== 'Glycol';
  valueField(glycol, 'glycol-type', 'Glycol type', 4818, { placeholder: 'Please Enter' });
  valueField(glycol, 'concentration', 'Measured system concentration', 4892, { value: '10', unit: '%' });
  valueField(work, 'water-quality', 'Water quality / treatment basis', 4966, { placeholder: 'Enter test result or treatment reference' });
  const updateRefrigerant = value => {
    const hidden = value === 'No';
    reference.hidden = hidden;
    linkedCards.get('refrigerant-qualification').hidden = hidden;
  };
  const refrigerant = valueField(work, 'refrigerant', 'Was refrigerant work performed?', 5040, {
    value: 'Yes', values: yesNo, change: updateRefrigerant
  });
  updateRefrigerant(refrigerant.value);
  valueField(reference, 'competence', 'Applicable competence / record reference', 5114, { value: 'GSDG2346745332' });
}

const samplePhoto = { url: '../assets/sample-photo.png?v=2' };

function chooseLocalPhoto(capture, onPhoto) {
  const input = get('photo-file');
  input.value = '';
  if (capture) input.setAttribute('capture', 'environment');
  else input.removeAttribute('capture');
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      toast('Could not open this photo');
      return;
    }
    onPhoto({ url, local: true });
  };
  input.click();
}

function showPhotoSources(trigger, onPhoto) {
  const sheet = createSheet('Add photo', 'photo-source', 'picker');
  restoreFocus = trigger;
  const heading = document.createElement('h2');
  heading.textContent = 'Add photo';
  const options = document.createElement('div');
  options.className = 'picker-options';
  const action = (label, run) => {
    const button = pickerButton(label, () => {
      closeSheet();
      run();
    });
    button.className = 'picker-option';
    return button;
  };
  options.append(
    action('Take photo', () => {
      if (window.matchMedia('(pointer: coarse)').matches) {
        chooseLocalPhoto(true, photo => onPhoto(photo, 'Photo added'));
      } else {
        onPhoto(samplePhoto, 'Sample photo added');
      }
    }),
    action('Upload photo', () => chooseLocalPhoto(false, photo => onPhoto(photo, 'Photo uploaded')))
  );
  const footer = document.createElement('div');
  footer.className = 'picker-footer';
  const cancel = action('Cancel', () => {});
  cancel.className = 'photo-cancel';
  const safeArea = document.createElement('div');
  safeArea.className = 'picker-indicator';
  safeArea.setAttribute('aria-hidden', 'true');
  footer.append(cancel, safeArea);
  sheet.append(heading, options, footer);
  sheet.tabIndex = -1;
  sheet.focus({ preventScroll: true });
}

function mountPhoto(key, label, region, x, y, entries, { initial = false, expandable = false } = {}) {
  let media = Object.hasOwn(state.photos, key) ? state.photos[key] : (initial ? samplePhoto : null);

  const mask = document.createElement('div');
  mask.className = 'photo-mask';
  place(region, mask, x - 4, y - 4, 82, 78);
  const thumb = document.createElement('div');
  thumb.dataset.photo = key;
  place(region, thumb, x, y, 74, 70);
  const open = spot(thumb, 'Preview photo for ' + label, [0, 0, 70, 70], () => {
    if (media) showDialog(label, '', [{ label: 'Close' }], media.url);
  });
  open.classList.add('photo-control');
  const image = new Image();
  image.alt = '';
  open.append(image);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'photo-remove';
  remove.setAttribute('aria-label', 'Remove photo for ' + label);
  remove.textContent = '×';
  place(thumb, remove, 56, -4, 18, 18);

  function refresh() {
    thumb.hidden = !media;
    mask.hidden = Boolean(media);
    if (expandable) region.hidden = !media;
    if (media) image.src = media.url;
    else image.removeAttribute('src');
    open.setAttribute('aria-label', (media === samplePhoto ? 'Preview sample photo for ' : 'Preview photo for ') + label);
  }

  function save(next, message) {
    const previous = state.photos[key];
    state.photos[key] = next;
    if (previous?.local && previous !== next) URL.revokeObjectURL(previous.url);
    media = next;
    refresh();
    if (region.isConnected) toast(message);
  }

  refresh();
  remove.addEventListener('click', () => save(null, 'Photo removed'));
  for (const [parent, accessibleName, rect] of entries) {
    const button = spot(parent, accessibleName, rect, () => showPhotoSources(button, save));
    button.setAttribute('aria-haspopup', 'dialog');
  }
}

function photo(region, key, label, addY, { initial, addLabelY, extraEntries = [] }) {
  mountPhoto(key, label, region, 106, addY + 4, [
    [region, 'Add photo for ' + label, [28, addY, 70, 70]],
    [region, 'Take / add photo for ' + label, [28, addLabelY - 3, 205, 26]],
    ...extraEntries
  ], { initial });
}

function mountPhotos(region) {
  const labels = ['Installation setting', 'Hydraulic overview', 'Electrical protection', 'Controller / measurements', 'Additional close-ups', 'Electrical protection (optional section)'];
  const coordinates = [[407, 371], [625, 589], [863, 827], [1135, 1099], [1353, 1317], [1591, 1555]];
  coordinates.forEach(([addY, labelY], index) => {
    photo(region, index === 1 ? 'hydraulic-photo' : 'evidence-' + index, labels[index], addY, { initial: true, addLabelY: labelY });
  });
  field(region, 'photo-notes', 'Photo evidence notes', [28, 1734, 319, 76], { area: true, placeholder: '例如：照片为本机供电回路测试报告' });
}

function readout(region, x, y, width, height, text, muted = false) {
  const native = document.createElement('div');
  native.className = 'readout';
  native.textContent = text;
  if (muted) native.style.color = '#8791a5';
  return place(region, native, x, y, width, height);
}

function followUpItems(checks = applicableChecks()) {
  const items = [];
  const filled = key => Boolean(state.fields[key]?.trim());
  if (!filled('water-volume')) items.push('Estimated effective water volume');
  if ((state.fields.freeze ?? 'Glycol') === 'Glycol') {
    if (!filled('glycol-type')) items.push('Glycol type');
    if (state.fields.concentration === '') items.push('Measured system concentration');
  }
  if (!filled('water-quality')) items.push('Water quality / treatment basis');
  for (const check of checks) {
    if (!checkPassed(check)) items.push(check.label);
  }
  const method = state.fields['electrical-evidence-method'] ?? defaultEvidenceMethod;
  if (method === defaultEvidenceMethod ? state.photos.electrical === null : !filled('electrical-notes')) {
    items.push('Electrical test evidence');
  }
  for (const [key, label] of [
    ['evidence-0', 'Installation setting'],
    ['hydraulic-photo', 'Hydraulic overview'],
    ['evidence-2', 'Electrical protection']
  ]) {
    if (state.photos[key] === null) items.push(label);
  }
  if (!state.confirmed) items.push('Engineer confirmation');
  return items;
}

function showCheckCount(region, complete, total) {
  const counter = document.createElement('span');
  counter.className = 'review-check-count';
  counter.textContent = complete + '/' + total + ' Items';
  place(region, counter, 264, 460, 83, 22);
}

function mountReview(region) {
  const cap = document.createElement('div');
  cap.className = 'art-seam';
  place(region, cap, 16, 957, 319, 1);
  if (state.fields.sn && state.fields.sn !== sampleSN) readout(region, 28, 254, 319, 27, 'STU1-C16R290 · SN ' + state.fields.sn);
  if (state.fields.address && state.fields.address !== sampleAddress) readout(region, 28, 325, 319, 27, state.fields.address);
  if (state.fields['installation-date'] && state.fields['installation-date'] !== '2026-10-01') {
    readout(region, 28, 396, 319, 27, state.fields['installation-date'].replaceAll('-', '/'));
  }
  const checks = applicableChecks();
  showCheckCount(region, checks.filter(checkPassed).length, checks.length);
  spot(region, 'View items needing follow-up', [28, 524, 319, 52], () => showFollowUp(true));
  field(region, 'engineer-note', 'Outstanding items / issues and action', [28, 782, 319, 76], {
    area: true, placeholder: 'Record any incomplete work and planned action'
  });
  const check = checkbox(region, 'Confirm installation record', [16, 894, 16, 16], state.confirmed, value => {
    state.confirmed = value;
  });
  spot(region, 'Toggle engineer confirmation', [39, 886, 320, 62], () => check.click());
}

function submit() {
  if (!state.confirmed) {
    scroll.scrollTop = scroll.scrollHeight;
    content.querySelector('[role="checkbox"]').focus();
    toast('Confirm the record before submitting');
    return;
  }
  const title = followUpItems().length ? 'Pending follow-up' : 'Record submitted';
  showDialog(title, 'The sample record has been submitted in this preview.', [
    { label: 'Back to registration', primary: true, action: () => navigation('entry') },
    { label: 'Close' }
  ]);
}

const recordScreens = [
  { image: 'record-device', top: 142, endBody: 1377, height: 1491 },
  { image: 'record-system', top: 142, endBody: 1265, height: 1403 },
  { image: 'record-site', top: 142, endBody: 2888, height: 3026 },
  { image: 'record-photos', top: 142, endBody: 1304, height: 1442 },
  { image: 'record-review', top: 88, endBody: 794, height: 932 }
];

const recordPhotoSpots = {
  1: [[28, 1177, 1, 'Hydraulic overview']],
  2: [
    [28, 369, 1, 'Outdoor clearances'],
    [28, 569, 1, 'Indoor service clearances'],
    [28, 2199, 1, 'Electrical test evidence']
  ],
  3: [
    [28, 323, 1, 'Installation setting'], [110, 323, 2, 'Installation setting, photo 2'],
    [28, 473, 3, 'Hydraulic overview'], [110, 473, 4, 'Hydraulic overview, photo 2'],
    [28, 623, 3, 'Electrical protection'], [110, 623, 5, 'Electrical protection, photo 2'],
    [28, 807, 6, 'Controller / measurements'], [28, 957, 7, 'Additional close-ups'],
    [28, 1107, 1, 'Electrical protection, optional']
  ]
};

const recordPending = [
  'Outdoor clearances', 'Breaker, RCD and cabling', 'System flushed',
  'Estimated effective water volume', 'Glycol type', 'Water quality / treatment basis'
];

function mountRecord(step) {
  const { image, top, endBody, height } = recordScreens[step];
  const last = recordScreens.length - 1;
  const topRegion = artwork(header, image, 0, top);
  const bodyRegion = artwork(content, image, top, endBody);
  const returnLabel = recordContext.source === 'history' ? 'Back to History' : 'Back to registration';
  const returnToSource = () => navigation(recordContext.source);
  spot(topRegion, 'Back', [0, 40, 48, 46], returnToSource);
  if (step < last) {
    stepNames.forEach((label, index) => {
      if (step !== index) {
        spot(topRegion, 'View ' + label + ' details', [25 + index * 82, 87, 78, 55], () => navigation('record', index));
      }
    });
  }
  if (step === 0) {
    help(bodyRegion, 'Equipment', 96, 508);
    help(bodyRegion, 'Training authorisation code', 214, 1314.5);
  }
  if (step === 1) {
    help(bodyRegion, 'Heating / cooling zones', 190, 417.5);
    help(bodyRegion, 'Hydraulic overview', 179, 1147);
  }
  if (step === 2) {
    help(bodyRegion, 'Supply cable cross-section', 214, 1778.5);
    help(bodyRegion, 'Estimated effective water volume', 267, 2347.5);
    readout(bodyRegion, 28, 2369, 319, 27, '—', true);
  }
  for (const [x, y, imageIndex, label] of recordPhotoSpots[step] ?? []) {
    spot(bodyRegion, 'View photo: ' + label, [x, y, 70, 70], () =>
      showDialog(label, '', [{ label: 'Close' }], '../assets/record-photo-' + imageIndex + '.png'));
  }
  if (step === last) {
    readout(bodyRegion, 28, 254, 319, 27, 'TRENE-HP300 · SN ' + sampleSN);
    showCheckCount(bodyRegion, 11, 14);
    const seam = document.createElement('div');
    seam.className = 'art-seam';
    place(bodyRegion, seam, 16, endBody - 1, 319, 1);
    spot(bodyRegion, 'View items needing follow-up', [28, 496, 319, 52], () => showFollowUp(false, recordPending));
  }

  const actions = document.createElement('div');
  actions.className = 'record-actions';
  if (step > 0) actions.append(pickerButton('Last', () => navigation('record', step - 1)));
  const primary = step < last
    ? pickerButton('Next', () => navigation('record', step + 1))
    : pickerButton(returnLabel, returnToSource);
  primary.className = 'primary';
  actions.append(primary);
  footer.append(actions);
  artwork(footer, image, height - 34, height);
}

function mountNavigation(page, top, bottom) {
  if (page === 'gateway') {
    spot(bottom, 'Open in SolaXCloud', [16, 678, 343, 52], () => {
      state.fields['registration-sn'] = sampleSN;
      navigation('entry');
    });
    spot(bottom, 'Commissioning in browser', [60, 739, 255, 44], () => navigation('entry'));
    return;
  }
  const back = previous[page] || (page === 'history' ? 'entry' : null);
  spot(top, 'Back', [0, 40, 48, 46], () => back ? navigation(back) : toast('Start of the selected flow'));
  if (page === 'entry') spot(top, 'History', [280, 40, 95, 45], () => navigation('history'));
  const step = stepIds.indexOf(page);
  if (step >= 0) {
    stepIds.slice(0, step).forEach((id, index) => {
      spot(top, 'Back to ' + stepNames[index], [25 + index * 82, 87, 78, 55], () => navigation(id));
    });
  }
  const actions = {
    device: [1421, 1483],
    system: [1445, 1497],
    site: [5152, 5204],
    photos: [1828, 1880],
    review: [958, 1010]
  }[page];
  if (!actions) return;
  const [save, action] = actions;
  spot(bottom, 'Save draft', [114, save, 147, page === 'device' ? 42 : 44], saveDraft);
  if (page === 'review') {
    const cap = document.createElement('div');
    cap.className = 'art-seam';
    place(bottom, cap, 16, 958, 319, 1);
    spot(bottom, 'Confirm & submit', [16, action, 343, 52], submit);
  } else if (page === 'device') {
    spot(bottom, 'Next', [16, action, 343, 52], () => navigation(next[page]));
  } else {
    spot(bottom, 'Last', [16, action, 166, 52], () => navigation(back));
    spot(bottom, 'Next', [193, action, 166, 52], () => navigation(next[page]));
  }
}

function render(page, stateIndex = 0) {
  const record = page === 'record';
  if (!Object.hasOwn(screens, page) && !record) return;
  const step = recordScreens[stateIndex] ? stateIndex : 0;
  const scrollKey = record ? ['record', recordContext.source, recordContext.index, step].join('-') : page;
  if (currentScrollKey !== scrollKey) {
    clearToast();
    closeHelp();
    if (currentScrollKey) state.scroll[currentScrollKey] = scroll.scrollTop;
    closeSheet({ focus: false });
    currentScrollKey = scrollKey;
    document.body.dataset.page = page;
    [header, content, footer].forEach(region => region.replaceChildren());
    if (record) {
      document.body.dataset.recordStep = step;
      mountRecord(step);
    } else {
      delete document.body.dataset.recordStep;
      const [head, tail, end] = screens[page];
      const top = artwork(header, page, 0, head);
      const bottom = artwork(footer, page, tail, end);
      const sectioned = { device: mountDevice, system: mountSystem, site: mountSite };
      const regular = { entry: mountEntry, history: mountHistory, photos: mountPhotos, review: mountReview };
      mountNavigation(page, top, bottom);
      if (sectioned[page]) sectioned[page]();
      else {
        const body = artwork(content, page, head, tail);
        regular[page]?.(body);
      }
    }
    scroll.scrollTop = state.scroll[scrollKey] ?? 0;
  }
  if (page === 'review' && stateIndex === 1) showFollowUp();
  else if (layer.dataset.kind === 'follow-up') closeSheet();
}

window.addEventListener('message', event => {
  if (event.source === parent && event.data?.type === 'review:render') render(event.data.page, event.data.state);
});
render('gateway');
