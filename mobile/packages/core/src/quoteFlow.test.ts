// Walks the real questionnaire the server sends (backend/src/main/resources/catalog/questionnaire.json) the way a
// customer does in the app, for every category and several phones, and checks what the customer sees:
// - opening a step never changes the live price (nothing is taken off for a question not answered yet);
// - a step with a required choice (a single choice, yes/no, an iPhone's battery health) cannot be left unanswered;
// - every iPhone asks for its battery health first, Android phones tick "Battery" if it is weak; after the last step
//   the live price is the price the order is booked at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { livePriceFromSheet, priceFromSheet, stepQuestionIds, type PriceSheet, type PriceSheetLine } from './priceSheet';
import { isStepComplete, stepsForDevice, withBatteryHealth, type Answers, type Questionnaire, type QuestionStep } from './questionnaire';

const root = join(__dirname, '../../../../backend/src');
const questionnaire = JSON.parse(readFileSync(join(root, 'main/resources/catalog/questionnaire.json'), 'utf8')) as Questionnaire;
const golden = JSON.parse(readFileSync(join(root, 'test/resources/golden/price-sheet-cases.json'), 'utf8')) as {
  sheets: Record<string, PriceSheet>;
};

const DEVICES: Record<string, string[]> = {
  smartphone: ['Oppo Find X9 Pro', 'iPhone 15 Pro', 'iPhone 13', 'Samsung Galaxy S24 Ultra', 'Samsung Galaxy Z Fold 6', 'OnePlus 12', 'Google Pixel 9'],
  tablet: ['Apple iPad Air'], watch: ['Apple Watch Series 9'], console: ['Sony PlayStation 5'], tv: ['Sony Bravia 55'],
  laptop: ['Apple MacBook Air M2'], camera: ['Canon EOS R6'], desktop: ['Apple iMac'], earbuds: ['Apple AirPods Pro'],
};

const ACCESSORY = (list: string, option: string) => list === 'accessories' || ['charger', 'box', 'bill'].includes(option);

/** A sheet that takes something off for every answer of every question, so any answer counted too early shows. */
function everythingCosts(steps: QuestionStep[], category: string): PriceSheet {
  const lines: PriceSheetLine[] = [];
  const line = (question: string, answer: string): PriceSheetLine =>
    ({ question, answer, kind: 'value', share: 0.05, part: null, cost: 0, confidence: 1, source: 'builtin' });
  const lists = (step: QuestionStep) => [{ id: step.id, options: step.options }, ...(step.sections ?? [])];
  for (const step of steps) {
    for (const q of step.questions ?? []) lines.push(line(q.id, 'true'), line(q.id, 'false'));
    for (const list of lists(step)) {
      for (const o of list.options ?? []) lines.push(line(list.id, ACCESSORY(list.id, o.id) ? `!${o.id}` : o.id));
    }
  }
  return {
    engineVersion: 'test', category, maxValue: 50_000, floor: 1_000, labourFirst: 0, labourExtra: 0, lines, caps: {},
    profitGuard: null, confidence: 1, maxValueSource: 'auto',
  };
}

/** The customer's answer to a whole step: the first choice, "yes", every accessory owned, a healthy battery. */
function answerStep(step: QuestionStep, answers: Answers): Answers {
  const next: Answers = { ...answers };
  for (const q of step.questions ?? []) next[q.id] = true;
  for (const list of [{ id: step.id, type: step.type, options: step.options }, ...(step.sections ?? [])]) {
    const options = list.options ?? [];
    if (!options.length) continue;
    if (list.type === 'single-select') next[list.id] = options.find(o => !o.stopsSale)!.id;
    else if (list.type !== 'combined-step') {
      next[list.id] = options.filter(o => ACCESSORY(list.id, o.id) || o.id === 'battery_health_high').map(o => o.id);
    }
  }
  return next;
}

const mustAnswer = (step: QuestionStep) =>
  !!step.questions?.length || step.type === 'single-select' || (step.sections ?? []).some(s => s.type === 'single-select')
  || [...(step.options ?? []), ...(step.sections ?? []).flatMap(s => s.options ?? [])].some(o => o.id === 'battery_health_low');

test('the real questionnaire has every category the apps sell', () => {
  for (const category of Object.keys(DEVICES)) assert.ok(questionnaire[category]?.length, category);
});

test('opening a step never changes the live price, on every device', () => {
  for (const [category, names] of Object.entries(DEVICES)) {
    for (const name of names) {
      const steps = stepsForDevice(questionnaire, category, name);
      const sheet = everythingCosts(steps, category);
      let answers: Answers = {};
      let shown = sheet.maxValue;
      steps.forEach((step, index) => {
        const where = `${name}, step ${index + 1}/${steps.length} (${step.id})`;
        assert.equal(livePriceFromSheet(sheet, steps, index, answers).price, shown, `${where}: price moved on opening`);
        if (mustAnswer(step)) assert.equal(isStepComplete(step, answers), false, `${where}: can be left unanswered`);
        answers = answerStep(step, answers);
        assert.equal(isStepComplete(step, answers), true, `${where}: cannot be left once answered`);
        shown = livePriceFromSheet(sheet, steps, index, answers).price;
      });
      // Past the last step (the offer): the live price is the booked price.
      assert.equal(livePriceFromSheet(sheet, steps, steps.length, answers).price, priceFromSheet(sheet, answers).price, name);
    }
  }
});

test('every iPhone asks for its battery health first and cannot leave it out; Android phones and other devices do not', () => {
  for (const name of DEVICES.smartphone!) {
    const issues = stepsForDevice(questionnaire, 'smartphone', name).find(s => s.id === 'functional_issues')!;
    const ids = issues.options!.map(o => o.id);
    if (name.includes('iPhone')) {
      assert.deepEqual(ids.slice(0, 2), ['battery_health_low', 'battery_health_high'], `${name}: battery health is not first`);
      assert.ok(!ids.includes('battery'), `${name}: still has "Battery"`);
      assert.equal(isStepComplete(issues, {}), false, `${name}: battery health can be skipped`);
      assert.equal(isStepComplete(issues, { functional_issues: ['battery_health_low'] }), true, name);
    } else {
      assert.ok(!ids.some(id => id.startsWith('battery_health')), `${name}: an Android phone is asked for its battery health`);
      assert.ok(ids.includes('battery'), `${name}: no "Battery" problem`);
      assert.equal(isStepComplete(issues, {}), true, `${name}: nothing ticked must be allowed`);
    }
  }
  const tablet = stepsForDevice(questionnaire, 'tablet', 'Apple iPad Air').find(s => s.id === 'functional_issues')!;
  assert.ok(!tablet.options!.some(o => o.id.startsWith('battery_health')), 'tablets keep "Battery"');
});

test('Oppo Find X9 Pro: flawless, healthy battery, then the last step opens at the same price', () => {
  // The case reported on 2026-12-08: with nothing chosen on the last step the price fell from the max to 45,230,
  // because an age not chosen yet counted as "No warranty" and accessories not ticked yet as missing.
  const sheet = golden.sheets.phone!;
  const steps = stepsForDevice(questionnaire, 'smartphone', 'Oppo Find X9 Pro');
  const last = steps.length - 1;
  assert.equal(steps[last]!.id, 'device_details');
  const answers: Answers = { physical_condition: 'flawless', body_condition: 'flawless', functional_issues: [] };
  assert.equal(livePriceFromSheet(sheet, steps, last - 1, answers).price, sheet.maxValue);
  assert.equal(livePriceFromSheet(sheet, steps, last, answers).price, sheet.maxValue, 'opening the last step took money off');
  assert.equal(isStepComplete(steps[last]!, answers), false, 'the last step can be left unanswered');
  // Once chosen, the age counts at once; the accessories not ticked count when the step is left (the offer).
  const aged = { ...answers, purchase_location: 'india', warranty: 'no' };
  const withAge = livePriceFromSheet(sheet, steps, last, aged).price;
  assert.ok(withAge < sheet.maxValue);
  assert.equal(priceFromSheet(sheet, aged, new Set(steps.flatMap(stepQuestionIds).filter(q => q !== 'accessories'))).price, withAge);
  assert.ok(priceFromSheet(sheet, aged).price < withAge, 'missing accessories come off on the offer');
  // A weak battery ("Battery" ticked) takes off what battery health below 85% takes off an iPhone: the server prices
  // both on the battery part (PartCatalog, MarketCuts 14.5%). This sheet has the health line only, so price it alike.
  const low = sheet.lines.find(l => l.question === 'functional_issues' && l.answer === 'battery_health_low')!;
  const withBattery: PriceSheet = { ...sheet, lines: [...sheet.lines, { ...low, answer: 'battery' }] };
  const weak = { ...answers, functional_issues: ['battery'] };
  assert.ok(livePriceFromSheet(withBattery, steps, last - 1, weak).price < sheet.maxValue, '"Battery" took nothing off');
  assert.equal(priceFromSheet(withBattery, weak).price, priceFromSheet(sheet, { ...answers, functional_issues: ['battery_health_low'] }).price);
});

test('battery answers saved under another rule fit the steps: iPhone health, Android "Battery"', () => {
  const iphone = stepsForDevice(questionnaire, 'smartphone', 'iPhone 15 Pro');
  assert.deepEqual(withBatteryHealth(iphone, { functional_issues: ['wifi', 'battery'] }).functional_issues, ['wifi', 'battery_health_low']);
  assert.deepEqual(withBatteryHealth(iphone, { functional_issues: ['battery', 'battery_health_high'] }).functional_issues, ['battery_health_low']);
  const kept = { functional_issues: ['wifi', 'battery_health_high'] };
  assert.equal(withBatteryHealth(iphone, kept), kept, 'an iPhone health answer stays: the same object');
  // An Android phone booked while every phone asked for its battery health.
  const android = stepsForDevice(questionnaire, 'smartphone', 'Oppo Find X9 Pro');
  assert.deepEqual(withBatteryHealth(android, { functional_issues: ['wifi', 'battery_health_low'] }).functional_issues, ['wifi', 'battery']);
  assert.deepEqual(withBatteryHealth(android, { functional_issues: ['battery_health_high', 'speaker'] }).functional_issues, ['speaker']);
  assert.deepEqual(withBatteryHealth(android, { functional_issues: ['battery', 'battery_health_high'] }).functional_issues, ['battery']);
  const untouched = { functional_issues: ['wifi'] };
  assert.equal(withBatteryHealth(android, untouched), untouched, 'nothing to change: the same object');
  const tablet = stepsForDevice(questionnaire, 'tablet', 'Apple iPad Air');
  const tabletAnswers = { functional_issues: ['battery'] };
  assert.equal(withBatteryHealth(tablet, tabletAnswers), tabletAnswers, 'tablets keep "Battery"');
});
