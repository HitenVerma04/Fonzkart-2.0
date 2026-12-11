import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  batteryCycleBand,
  describeAnswers,
  groupOptions,
  isRequired,
  isShown,
  isStepComplete,
  questionnaireCategory,
  stepsForDevice,
  toggleOption,
  withAnswer,
  withSkippedAnswers,
  withBillRule,
  QUESTION_HINTS,
  type Questionnaire,
  type QuestionStep,
} from './questionnaire';
import { cleanPincode, isCompletePincode } from './pincode';

const single: QuestionStep = {
  id: 'physical_condition', title: 'Screen', type: 'single-select',
  options: [{ id: 'good', label: 'Good' }, { id: 'average', label: 'Average' }],
};
const issues: QuestionStep = {
  id: 'functional_issues', title: 'Issues', type: 'multi-select-grid',
  options: [{ id: 'wifi', label: 'WiFi' }, { id: 'battery', label: 'Battery' }, { id: 'camera', label: 'Camera' }],
};
const yesNo: QuestionStep = {
  id: 'core_functionality', title: 'Check',
  questions: [{ id: 'power', text: 'Turns on?' }, { id: 'touch', text: 'Touch works?' }],
};
const combined: QuestionStep = {
  id: 'device_details', title: 'Details', type: 'combined-step',
  sections: [
    { id: 'purchase_location', title: 'Bought where?', type: 'single-select', options: [{ id: 'india', label: 'India' }] },
    { id: 'accessories', title: 'You have', type: 'multi-select', options: [{ id: 'box', label: 'Box' }, { id: 'bill', label: 'Bill' }] },
  ],
};
const questionnaire: Questionnaire = { smartphone: [single, issues, combined], watch: [yesNo], tv: [single] };

test('category mapping matches the website', () => {
  assert.equal(questionnaireCategory('smartwatch'), 'watch');
  assert.equal(questionnaireCategory('smarttv'), 'tv');
  assert.equal(questionnaireCategory(undefined), 'smartphone');
  assert.equal(questionnaireCategory('laptop'), 'laptop');
  assert.deepEqual(stepsForDevice(questionnaire, 'smarttv', 'Bravia').map(s => s.id), ['physical_condition']);
  assert.deepEqual(stepsForDevice(questionnaire, 'drone', 'X').map(s => s.id), ['physical_condition', 'functional_issues', 'device_details']);
});

test('iPhones get battery health options first instead of "Battery"; Android phones and other devices keep "Battery"', () => {
  const ids = (name: string, category = 'smartphone') => stepsForDevice(questionnaire, category, name)[1]!.options!.map(o => o.id);
  const health = ['battery_health_low', 'battery_health_high', 'wifi', 'camera'];
  const plain = ['wifi', 'battery', 'camera'];
  assert.deepEqual(ids('iPhone 14 Pro'), health);
  assert.deepEqual(ids('iPhone Duo'), health);
  assert.deepEqual(stepsForDevice(questionnaire, undefined, 'iPhone 13')[1]!.options!.map(o => o.id), health, 'no category: a phone');
  assert.deepEqual(ids('Galaxy S24'), plain);
  assert.deepEqual(ids('Oppo Find X9 Pro'), plain);
  assert.deepEqual(ids('Galaxy Z Fold 6'), plain);
  assert.deepEqual(ids('Google Pixel 10 Pro'), plain);
  const tablets: Questionnaire = { ...questionnaire, tablet: [single, issues] };
  assert.deepEqual(stepsForDevice(tablets, 'tablet', 'iPad Air')[1]!.options!.map(o => o.id), plain);
  assert.deepEqual(questionnaire.smartphone![1]!.options!.map(o => o.id), plain, 'source untouched');
  // Under their own heading, apart from the charging port, and that heading comes first on the page.
  const iphone = stepsForDevice(questionnaire, 'smartphone', 'iPhone 14 Pro')[1]!;
  assert.deepEqual(iphone.options!.filter(o => o.id.startsWith('battery_health')).map(o => o.group), ['Battery health', 'Battery health']);
  const grouped = groupOptions([
    { id: 'wifi', label: 'WiFi', group: 'Network & connectivity' }, { id: 'speaker', label: 'Speaker', group: 'Sound & vibration' },
    ...iphone.options!.filter(o => o.id.startsWith('battery_health')),
  ], 'functional_issues');
  assert.equal(grouped[0]!.title, 'Battery health', 'battery health heads the page');
});

test('step completion follows the website rules', () => {
  assert.equal(isStepComplete(single, {}), false);
  assert.equal(isStepComplete(single, { physical_condition: 'good' }), true);
  assert.equal(isStepComplete(issues, {}), true, 'multi-select is optional');
  assert.equal(isStepComplete(yesNo, { power: true }), false);
  assert.equal(isStepComplete(yesNo, { power: true, touch: false }), true);
  assert.equal(isStepComplete(combined, { accessories: ['box'] }), false);
  assert.equal(isStepComplete(combined, { purchase_location: 'india' }), true);
});

test('every iPhone must give exactly one battery health; Android phones need not', () => {
  for (const name of ['iPhone 15', 'iPhone 17 Pro Max', 'iPhone Duo']) {
    const phoneIssues = stepsForDevice(questionnaire, 'smartphone', name)[1]!;
    assert.equal(isStepComplete(phoneIssues, {}), false, name + ': battery health is required');
    assert.equal(isStepComplete(phoneIssues, { functional_issues: ['wifi'] }), false, name);
    assert.equal(isStepComplete(phoneIssues, { functional_issues: ['battery_health_high'] }), true, name);
    assert.equal(isRequired('functional_issues', phoneIssues.type, phoneIssues.options), true, name);
  }
  for (const name of ['Oppo Find X9 Pro', 'Galaxy Z Fold 6', 'Google Pixel 9']) {
    const phoneIssues = stepsForDevice(questionnaire, 'smartphone', name)[1]!;
    assert.equal(isStepComplete(phoneIssues, {}), true, name + ': nothing to tick is fine');
    assert.equal(isRequired('functional_issues', phoneIssues.type, phoneIssues.options), false, name);
  }
  assert.equal(isRequired('functional_issues', issues.type, issues.options), false, 'a list without battery health: optional');
  // Ticking one health replaces the other; tapping the ticked one keeps it.
  assert.deepEqual(toggleOption(['wifi', 'battery_health_low'], 'battery_health_high'), ['wifi', 'battery_health_high']);
  assert.deepEqual(toggleOption(['battery_health_high'], 'battery_health_high'), ['battery_health_high']);
});

test('the device age is asked of everyone and must be answered, with or without the bill', () => {
  const details: QuestionStep = {
    id: 'device_details', title: 'Details', type: 'combined-step',
    sections: [
      { id: 'purchase_location', title: 'Bought where?', type: 'single-select', options: [{ id: 'india', label: 'India' }] },
      { id: 'warranty', title: 'Device age', type: 'single-select', options: [{ id: '0_3_months', label: '0 - 3 Months' }, { id: 'no', label: 'No warranty' }] },
    ],
  };
  assert.equal(isShown('warranty', {}), true);
  assert.equal(isShown('warranty', { accessories: ['box'] }), true);
  assert.equal(QUESTION_HINTS.warranty, 'Warranty counts only with the original GST bill.');
  // Asked without the bill too, so it must be answered: an age or "No warranty".
  assert.equal(isStepComplete(details, { purchase_location: 'india' }), false);
  assert.equal(isStepComplete(details, { purchase_location: 'india', warranty: '0_3_months' }), true);
  assert.equal(isRequired('warranty', 'single-select'), true);
  // The customer's answers are sent as given: unticking the bill keeps the age.
  const answered = withAnswer({ accessories: ['bill'] }, 'warranty', '0_3_months');
  assert.deepEqual(withAnswer(answered, 'accessories', ['box']), { accessories: ['box'], warranty: '0_3_months' });
  assert.deepEqual(withSkippedAnswers([details], { accessories: ['box'], warranty: '0_3_months' }), { accessories: ['box'], warranty: '0_3_months' });
});

test('at pickup the device age counts only with the original GST bill', () => {
  const withBill = { accessories: ['box', 'bill'], warranty: '0_3_months' };
  assert.equal(withBillRule(withBill), withBill);
  assert.deepEqual(withBillRule({ accessories: ['box'], warranty: '0_3_months' }), { accessories: ['box'], warranty: 'no' });
  assert.deepEqual(withBillRule({ warranty: '3_6_months' }), { warranty: 'no' });
  const noAge = { accessories: ['box'] };
  assert.equal(withBillRule(noAge), noAge, 'devices without the age question are left as they are');
});

test('multi-select toggling keeps selection order', () => {
  assert.deepEqual(toggleOption(undefined, 'wifi'), ['wifi']);
  assert.deepEqual(toggleOption(['wifi'], 'camera'), ['wifi', 'camera']);
  assert.deepEqual(toggleOption(['wifi', 'camera'], 'wifi'), ['camera']);
});

test('answers are summarised with labels', () => {
  const lines = describeAnswers([single, issues, yesNo, combined], {
    physical_condition: 'average', functional_issues: ['camera', 'wifi'], power: false, touch: true,
    purchase_location: 'india', accessories: [],
  });
  assert.deepEqual(lines, [
    { title: 'Screen', value: 'Average' },
    { title: 'Issues', value: 'Camera, WiFi' },
    { title: 'Turns on?', value: 'No' },
    { title: 'Touch works?', value: 'Yes' },
    { title: 'Bought where?', value: 'India' },
  ]);
});

test('pincode input', () => {
  assert.equal(cleanPincode(' 600 01a7x9'), '600017');
  assert.equal(isCompletePincode('60001'), false);
  assert.equal(isCompletePincode('600017'), true);
});

test('stored model categories map to the website sell categories', async () => {
  const { sellCategoryOf } = await import('./categories');
  assert.equal(sellCategoryOf('mobile'), 'smartphone');
  assert.equal(sellCategoryOf('Smartphone'), 'smartphone');
  assert.equal(sellCategoryOf('ipad'), 'tablet');
  assert.equal(sellCategoryOf('smartwatch'), 'watch');
  assert.equal(sellCategoryOf('tv'), 'smarttv');
  assert.equal(sellCategoryOf('laptop'), 'laptop');
  assert.equal(sellCategoryOf(''), 'smartphone');
  assert.equal(sellCategoryOf(undefined), 'smartphone');
});

test('functional problems are shown under headings, from the options or the built-in list', async () => {
  const { groupOptions } = await import('./questionnaire');
  const options = [
    { id: 'wifi', label: 'WiFi' }, { id: 'front_camera', label: 'Front Camera' }, { id: 'speaker', label: 'Speaker' },
    { id: 'bluetooth', label: 'Bluetooth' }, { id: 'battery_health_low', label: 'Battery Health < 85%' }, { id: 'mystery', label: 'Mystery' },
  ];
  // A server without groups: the built-in list places them, in its order (an iPhone's battery health first); unknown
  // problems go last under "Miscellaneous".
  assert.deepEqual(groupOptions(options, 'functional_issues').map(g => `${g.title}: ${g.options.map(o => o.id).join(',')}`), [
    'Battery health: battery_health_low',
    'Network & connectivity: wifi,bluetooth',
    'Camera: front_camera',
    'Sound & vibration: speaker',
    'Miscellaneous: mystery',
  ]);
  // The options' own groups win, and other lists keep no headings unless their options carry one.
  assert.deepEqual(groupOptions([{ id: 'wifi', label: 'WiFi', group: 'Smart features' }], 'functional_issues')[0]?.title, 'Smart features');
  assert.deepEqual(groupOptions([{ id: 'charger', label: 'Charger' }, { id: 'box', label: 'Box' }], 'accessories'),
    [{ options: [{ id: 'charger', label: 'Charger' }, { id: 'box', label: 'Box' }] }]);
});

test('fold and flip phones get the hinge check, iPhones the iCloud lock, and a locked iPhone stops the sale', async () => {
  const { saleStoppedBy, deviceTraits } = await import('./questionnaire');
  const fold: QuestionStep = {
    id: 'fold_check', title: 'Fold & Flip Check', type: 'combined-step', showFor: 'foldable',
    sections: [{ id: 'hinge', title: 'Hinge', type: 'single-select', options: [{ id: 'fine', label: 'Fine' }, { id: 'faulty', label: 'Faulty' }] }],
  };
  const icloud: QuestionStep = {
    id: 'icloud_lock', title: 'iCloud', type: 'single-select', showFor: 'apple',
    options: [{ id: 'not_locked', label: 'Not locked' }, { id: 'locked', label: 'Still locked', stopsSale: 'Sign out first.' }],
  };
  const problems: QuestionStep = {
    id: 'functional_issues', title: 'Issues', type: 'multi-select-grid',
    options: [{ id: 'wifi', label: 'WiFi' }, { id: 'in_display', label: 'In-display', showFor: 'android' }],
  };
  const q: Questionnaire = { smartphone: [single, fold, icloud, problems] };
  const ids = (name: string) => stepsForDevice(q, 'smartphone', name).map(s => s.id).join(',');
  assert.equal(ids('Galaxy Z Fold5'), 'physical_condition,fold_check,functional_issues');
  assert.equal(ids('Galaxy Z Flip 6'), 'physical_condition,fold_check,functional_issues');
  assert.equal(ids('iPhone 15'), 'physical_condition,icloud_lock,functional_issues');
  assert.equal(ids('Galaxy S24'), 'physical_condition,functional_issues');
  // Options marked for Android phones are not shown on iPhones.
  assert.deepEqual(stepsForDevice(q, 'smartphone', 'iPhone 15').at(-1)?.options?.map(o => o.id), ['wifi']);
  assert.deepEqual(stepsForDevice(q, 'smartphone', 'Pixel 9').at(-1)?.options?.map(o => o.id), ['wifi', 'in_display']);
  assert.deepEqual(deviceTraits('OnePlus Open'), { apple: false, foldable: true, sideKey: 'alert_slider' });
  assert.deepEqual(deviceTraits('Galaxy S24 Ultra'), { apple: false, foldable: false, sideKey: null });

  assert.equal(saleStoppedBy(icloud, { icloud_lock: 'locked' }), 'Sign out first.');
  assert.equal(isStepComplete(icloud, { icloud_lock: 'locked' }), false);
  assert.equal(isStepComplete(icloud, { icloud_lock: 'not_locked' }), true);
  assert.equal(isStepComplete(fold, {}), false);
  assert.equal(isStepComplete(fold, { hinge: 'faulty' }), true);
});

test('the side key tile shows only on phones that have one, named as on the phone', async () => {
  const { sideKeyOf } = await import('./questionnaire');
  const expected: Record<string, string | null> = {
    'iPhone X': 'ring_switch', 'iPhone 14 Pro Max': 'ring_switch', 'iPhone 15 Plus': 'ring_switch',
    'iPhone 15 Pro': 'action_button', 'iPhone 16e': 'action_button', 'iPhone 17 Air': 'action_button',
    'OnePlus 8T': 'alert_slider', 'OnePlus 12R': 'alert_slider', 'OnePlus 13': 'alert_slider', 'OnePlus Open': 'alert_slider',
    'OnePlus Nord': 'alert_slider', 'OnePlus Nord 2T 5G': 'alert_slider', 'OnePlus Nord 4': 'alert_slider',
    'OnePlus 13S': 'plus_key', 'OnePlus 15': 'plus_key', 'OnePlus 15R': 'plus_key', 'OnePlus Nord 5': 'plus_key',
    'OnePlus 10T': null, 'OnePlus Nord CE 3 5G': null, 'OnePlus Nord N20 SE': null, 'OnePlus N6': null, 'Galaxy S24': null,
  };
  for (const [name, key] of Object.entries(expected)) assert.equal(sideKeyOf(name), key, name);

  const buttons: QuestionStep = {
    id: 'functional_issues', title: 'Issues', type: 'multi-select-grid',
    options: [
      { id: 'power_button', label: 'Power Button' },
      { id: 'silent_button', label: 'Ring / Silent Switch', showFor: 'ring_switch' },
      { id: 'silent_button', label: 'Action Button', showFor: 'action_button' },
      { id: 'silent_button', label: 'Alert Slider', showFor: 'alert_slider' },
    ],
  };
  const labels = (name: string) => stepsForDevice({ smartphone: [buttons] }, 'smartphone', name)[0]?.options?.map(o => o.label);
  assert.deepEqual(labels('iPhone 13'), ['Power Button', 'Ring / Silent Switch']);
  assert.deepEqual(labels('iPhone 16 Pro'), ['Power Button', 'Action Button']);
  assert.deepEqual(labels('OnePlus 11R 5G'), ['Power Button', 'Alert Slider']);
  assert.deepEqual(labels('Galaxy S24'), ['Power Button']);
});

test('a battery cycle count read off a laptop picks its answer', () => {
  assert.equal(batteryCycleBand(0), 'under_300');
  assert.equal(batteryCycleBand(299), 'under_300');
  assert.equal(batteryCycleBand(300), '300_599');
  assert.equal(batteryCycleBand(999), '600_999');
  assert.equal(batteryCycleBand(1000), '1000_plus');
});
