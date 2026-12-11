// The device questionnaire as the website runs it (components/sell/ChecklistWizard.tsx). The steps come from the
// backend (GET /api/catalog/questionnaire); these rules pick the steps for a device, record answers in the shape
// the price rules expect, and decide when a step may be left.

export interface QuestionOption {
  id: string;
  label: string;
  description?: string;
  icon?: string;
  /** The heading this option is shown under in a tick-all-that-apply list ("Camera", "Buttons & controls"). */
  group?: string;
  /** Only for some devices: "apple" (iPhones), "android" (every other phone) or "foldable" (fold and flip phones). */
  showFor?: string;
  /** Choosing this means Fonzkart cannot buy the device as it is: the reason and what to do, shown instead of Continue. */
  stopsSale?: string;
}

export interface YesNoQuestion {
  id: string;
  text: string;
  subtext?: string;
  type?: string;
}

export interface QuestionSection {
  id: string;
  title: string;
  type: 'single-select' | 'multi-select' | string;
  options?: QuestionOption[];
  showFor?: string;
}

export interface QuestionStep {
  id: string;
  title: string;
  subtitle?: string;
  /** Absent on yes/no steps, which carry `questions` instead. */
  type?: 'single-select' | 'multi-select' | 'multi-select-grid' | 'combined-step' | string;
  options?: QuestionOption[];
  questions?: YesNoQuestion[];
  sections?: QuestionSection[];
  /** Only for some devices, as on an option. */
  showFor?: string;
}

export type Questionnaire = Record<string, QuestionStep[]>;

/** Answers keyed by step, section or question id: an option id, a list of option ids, or yes/no. */
export type Answers = Record<string, string | string[] | boolean>;

/** The questionnaire category for a sell category (smartwatch → watch, smarttv → tv; none → smartphone). */
export function questionnaireCategory(category: string | undefined): string {
  if (category === 'smartwatch') return 'watch';
  if (category === 'smarttv') return 'tv';
  return category || 'smartphone';
}

/** Words in a folding phone's name (Galaxy Z Fold / Flip, Razr, OnePlus Open, ...), as the backend's PartCatalog. */
const FOLD_WORDS = ['fold', 'flip', 'razr', 'duo', 'open', 'magic v'];

/** The extra side key a phone has: iPhone ring / silent switch or Action Button, OnePlus Alert Slider or Plus Key. */
export type SideKey = 'ring_switch' | 'action_button' | 'alert_slider' | 'plus_key';
const SIDE_KEYS: string[] = ['ring_switch', 'action_button', 'alert_slider', 'plus_key'];

/** The side key of a phone, by its name (null: none, as on Samsung, OnePlus 10T or the Nord CE and N phones). */
export function sideKeyOf(deviceName: string): SideKey | null {
  const name = deviceName.toLowerCase().replace(/\s+/g, ' ').trim();
  if (name.includes('iphone')) {
    // iPhone 15 Pro and every iPhone from the 16 on (16e, 17 Air, Duo too) have the Action Button; older ones the switch.
    const n = Number(/iphone (\d+)/.exec(name)?.[1] ?? 0);
    if (n === 0) return /iphone (air|duo)/.test(name) ? 'action_button' : 'ring_switch'; // X, XR, XS: switch
    if (n >= 16 || (n === 15 && name.includes('pro'))) return 'action_button';
    return 'ring_switch';
  }
  if (!name.includes('oneplus')) return null;
  if (/nord ce|nord n|oneplus n\d|oneplus 10t/.test(name)) return null;
  if (/oneplus (13s|15)|oneplus nord 5\b/.test(name)) return 'plus_key';
  if (/oneplus (8|9|10|11|12|13)|oneplus open|oneplus nord( [1-4]t?\b|$| 5g)/.test(name)) return 'alert_slider';
  return null;
}

/** Whether a device name is an iPhone, whether it folds (the backend decides the same way), and its side key. */
export function deviceTraits(deviceName: string): { apple: boolean; foldable: boolean; sideKey: SideKey | null } {
  const name = ` ${deviceName.toLowerCase()} `;
  return { apple: name.includes('iphone'), foldable: FOLD_WORDS.some(w => name.includes(` ${w}`)), sideKey: sideKeyOf(deviceName) };
}

/**
 * Whether a step, section or option with this `showFor` is shown for the device (none: for every device): apple,
 * android, foldable, or a side key (ring_switch, action_button, alert_slider, plus_key).
 */
export function shownFor(showFor: string | undefined, traits: { apple: boolean; foldable: boolean; sideKey?: SideKey | null }): boolean {
  if (!showFor) return true;
  if (showFor === 'apple') return traits.apple;
  if (showFor === 'android') return !traits.apple;
  if (showFor === 'foldable') return traits.foldable;
  if (SIDE_KEYS.includes(showFor)) return traits.sideKey === showFor;
  return true;
}

/**
 * The steps shown for a device. Unknown categories get the smartphone steps. Steps, sections and options marked
 * `showFor` appear only on those devices (the iCloud lock on iPhones, the hinge on fold and flip phones). An iPhone
 * shows its battery health in Settings, so on iPhones the "Battery" issue becomes battery health below / above 85%,
 * as on the website: one of the two must be chosen, and it comes first on the page, under its own heading ("Battery
 * health"). Android phones mostly do not show a battery health, so they keep "Battery" (tick it if the battery is
 * weak), as do tablets, watches and the rest.
 */
export function stepsForDevice(questionnaire: Questionnaire, category: string | undefined, deviceName: string): QuestionStep[] {
  const traits = deviceTraits(deviceName);
  const keep = <T extends { showFor?: string }>(list: T[] | undefined) => list?.filter(item => shownFor(item.showFor, traits));
  const own = questionnaire[questionnaireCategory(category)];
  const phone = !own || questionnaireCategory(category) === 'smartphone';
  const all = own ?? questionnaire.smartphone ?? [];
  const steps = all
    .filter(step => shownFor(step.showFor, traits))
    .map(step => ({
      ...step,
      ...(step.options ? { options: keep(step.options) } : {}),
      ...(step.sections
        ? { sections: keep(step.sections)!.map(section => (section.options ? { ...section, options: keep(section.options) } : section)) }
        : {}),
    }));
  if (!phone || !traits.apple) return steps;
  return steps.map(step => {
    if (step.id !== 'functional_issues' || !step.options?.some(option => option.id === 'battery')) return step;
    const health: QuestionOption[] = [
      { id: 'battery_health_low', label: 'Battery Health < 85%', icon: 'Battery', group: BATTERY_HEALTH },
      { id: 'battery_health_high', label: 'Battery Health > 85%', icon: 'Battery', group: BATTERY_HEALTH },
    ];
    return { ...step, options: [...health, ...step.options.filter(option => option.id !== 'battery')] };
  });
}

/** The heading of a phone's battery health choice. */
export const BATTERY_HEALTH = 'Battery health';

/**
 * Options of which exactly one must be ticked whenever a list shows them: a phone's battery health is either below or
 * above 85%. Ticking one unticks the other, and the list cannot be left until one is ticked.
 */
export const ONE_OF: string[][] = [['battery_health_low', 'battery_health_high']];

/**
 * The battery answer in the form these steps ask for it, for answers given under other rules (an order booked from
 * an older app or website, or while every phone asked for its battery health):
 * - steps with the battery health (iPhones): a ticked "Battery" problem becomes battery health below 85%;
 * - steps with "Battery" (Android phones): battery health below 85% becomes a ticked "Battery" (it costs the same),
 *   and battery health above 85% (no problem) is dropped.
 * So the answer is shown, can be changed, and is never priced as a hidden answer. Anything else comes back as it is
 * (the same object).
 */
export function withBatteryHealth(steps: QuestionStep[], answers: Answers): Answers {
  const ids = new Set((steps.find(s => s.id === 'functional_issues')?.options ?? []).map(o => o.id));
  const list = answers.functional_issues;
  if (!Array.isArray(list)) return answers;
  if (ids.has('battery_health_low') && !ids.has('battery') && list.includes('battery')) {
    const rest = list.filter(id => id !== 'battery' && id !== 'battery_health_high');
    return { ...answers, functional_issues: rest.includes('battery_health_low') ? rest : [...rest, 'battery_health_low'] };
  }
  if (ids.has('battery') && !ids.has('battery_health_low') && list.some(id => id === 'battery_health_low' || id === 'battery_health_high')) {
    const weak = list.includes('battery_health_low');
    const rest = list.filter(id => id !== 'battery_health_low' && id !== 'battery_health_high' && id !== 'battery');
    return { ...answers, functional_issues: weak || list.includes('battery') ? [...rest, 'battery'] : rest };
  }
  return answers;
}

/**
 * Questions asked only when a list has a certain option ticked (hidden, they count as `otherwise`). None at the
 * moment: the device age (its warranty) is asked of everyone, whether or not the original GST bill is ticked, under
 * its hint (QUESTION_HINTS). The executive's check at pickup takes the warranty value off when there is no bill
 * (withBillRule).
 */
export const SHOWN_WITH: Record<string, { list: string; option: string; otherwise: string; hint: string }> = {};

/** A one-line note shown under a question. */
export const QUESTION_HINTS: Record<string, string> = {
  warranty: 'Warranty counts only with the original GST bill.',
};

/**
 * The answers as the executive's check at pickup prices them: without the original GST bill ticked under accessories,
 * the device age counts as out of warranty, so its warranty value comes off the quoted price.
 */
export function withBillRule(answers: Answers): Answers {
  const owned = answers.accessories;
  if (Array.isArray(owned) && owned.includes('bill')) return answers;
  return 'warranty' in answers ? { ...answers, warranty: 'no' } : answers;
}

/** Whether a question is asked with these answers (SHOWN_WITH; every question at the moment). */
export function isShown(key: string, answers: Answers): boolean {
  const need = SHOWN_WITH[key];
  if (!need) return true;
  const list = answers[need.list];
  return Array.isArray(list) && list.includes(need.option);
}

/** The answers after one changes, without answers to questions that change hid (unticking the bill clears the age). */
export function withAnswer(answers: Answers, key: string, value: Answers[string]): Answers {
  const next: Answers = { ...answers, [key]: value };
  for (const hidden of Object.keys(SHOWN_WITH)) {
    if (hidden in next && !isShown(hidden, next)) delete next[hidden];
  }
  return next;
}

/** The ONE_OF groups a list of options must answer. */
export function requiredGroups(options: QuestionOption[] | undefined): string[][] {
  const ids = new Set((options ?? []).map(o => o.id));
  return ONE_OF.filter(group => group.every(id => ids.has(id)));
}

/** Whether a question (step, section or yes/no) must be answered: marked with an asterisk. */
export function isRequired(key: string, type: string | undefined, options?: QuestionOption[]): boolean {
  if (type === 'single-select') return true;
  if (isMultiSelect(type)) return requiredGroups(options).length > 0;
  return type === undefined || type === 'yes-no' || type === 'boolean';
}

const listAnswered = (options: QuestionOption[] | undefined, value: Answers[string] | undefined) => {
  const list = Array.isArray(value) ? value : [];
  return requiredGroups(options).every(group => group.some(id => list.includes(id)));
};

/** The reason Fonzkart cannot buy the device, when an answer on this step says so (an iPhone still locked to iCloud). */
export function saleStoppedBy(step: QuestionStep, answers: Answers): string | undefined {
  const lists: [string, QuestionOption[] | undefined][] = [[step.id, step.options], ...(step.sections ?? []).map(s => [s.id, s.options] as [string, QuestionOption[] | undefined])];
  for (const [key, options] of lists) {
    const value = answers[key];
    const chosen = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
    const stop = options?.find(o => o.stopsSale && chosen.includes(o.id));
    if (stop) return stop.stopsSale;
  }
  return undefined;
}

/**
 * Whether "Continue" is allowed: required choices made (one battery health), every yes/no answered, and no answer
 * that stops the sale.
 */
export function isStepComplete(step: QuestionStep, answers: Answers): boolean {
  if (saleStoppedBy(step, answers)) return false;
  if (step.type === 'single-select') return !!answers[step.id] || !isShown(step.id, answers);
  if (step.questions) return step.questions.every(q => typeof answers[q.id] === 'boolean');
  if (step.type === 'combined-step') {
    return (step.sections ?? []).every(section =>
      section.type === 'single-select'
        ? !!answers[section.id] || !isShown(section.id, answers)
        : listAnswered(section.options, answers[section.id]));
  }
  return listAnswered(step.options, answers[step.id]);
}

/** The answers with hidden questions (SHOWN_WITH) filled in as they count. */
export function withSkippedAnswers(steps: QuestionStep[], answers: Answers): Answers {
  const keys = steps.flatMap(step => [step.id, ...(step.sections ?? []).map(section => section.id)]);
  const filled = { ...answers };
  for (const key of keys) {
    const need = SHOWN_WITH[key];
    if (need && !isShown(key, filled)) filled[key] = need.otherwise;
  }
  return filled;
}

/**
 * Adds or removes an option in a multi-select answer, keeping the order of selection. An option of a ONE_OF group
 * works like a radio button: it replaces the other options of its group and stays ticked when tapped again.
 */
export function toggleOption(current: Answers[string] | undefined, optionId: string): string[] {
  const list = Array.isArray(current) ? current : [];
  const group = ONE_OF.find(g => g.includes(optionId));
  if (group) return list.includes(optionId) ? list : [...list.filter(id => !group.includes(id)), optionId];
  return list.includes(optionId) ? list.filter(id => id !== optionId) : [...list, optionId];
}

/** True when the step (or section) records several choices. */
export function isMultiSelect(type: string | undefined): boolean {
  return type === 'multi-select' || type === 'multi-select-grid';
}

/**
 * The headings of the functional problems, in display order, and which problems go under each. The questionnaire
 * carries the same groups on each option (`group`); this list is used when it does not (a server from before the
 * groups), so every app version shows the problems grouped.
 */
export const ISSUE_GROUPS: { title: string; ids: string[] }[] = [
  // An iPhone's battery health comes first: it is the one choice on the page that must be made.
  { title: BATTERY_HEALTH, ids: ['battery_health_low', 'battery_health_high'] },
  { title: 'Network & connectivity', ids: ['wifi', 'sim1', 'sim2', 'bluetooth'] },
  { title: 'Display', ids: ['screen_replaced'] },
  { title: 'Camera', ids: ['camera_glass', 'back_camera', 'back_camera_blur', 'front_camera', 'front_camera_blur'] },
  { title: 'Sensors', ids: ['finger_sensor', 'face_sensor', 'proximity', 'heart_sensor', 'remote_sensor'] },
  { title: 'Buttons & controls', ids: ['power_button', 'volume_button', 'silent_button', 'buttons', 'crown', 'mode_dial'] },
  { title: 'Sound & vibration', ids: ['speaker', 'earpiece', 'microphone', 'audio_ic', 'vibrator', 'sound'] },
  { title: 'Battery', ids: ['battery'] },
  { title: 'Charging', ids: ['charging_port'] },
  { title: 'Battery & charging', ids: ['battery_low'] },
  { title: 'Display & power', ids: ['display_flicker', 'power_fault'] },
  { title: 'Ports & slots', ids: ['ports', 'hdmi_usb', 'card_slot', 'mic_jack'] },
];

/** The heading of problems that fit no other group (always shown last). */
export const MISC_GROUP = 'Miscellaneous';

/**
 * A list of options split under headings: each option's own `group`, or for the functional problems step the
 * group {@link ISSUE_GROUPS} gives it. Known headings come in ISSUE_GROUPS order, others in the order they appear,
 * and options with no heading last under "Miscellaneous". A list without any heading comes back as one group with no
 * title.
 */
export function groupOptions(options: QuestionOption[], stepId?: string): { title?: string; options: QuestionOption[] }[] {
  const headingOf = (o: QuestionOption) =>
    o.group ?? (stepId === 'functional_issues' ? ISSUE_GROUPS.find(g => g.ids.includes(o.id))?.title : undefined);
  if (!options.some(o => headingOf(o))) return [{ options }];
  const order = ISSUE_GROUPS.map(g => g.title);
  const groups = new Map<string, QuestionOption[]>();
  for (const o of options) {
    const title = headingOf(o) ?? MISC_GROUP;
    groups.set(title, [...(groups.get(title) ?? []), o]);
  }
  const rank = (title: string) => (title === MISC_GROUP ? 1e6 : order.includes(title) ? order.indexOf(title) : 1e3);
  return [...groups.entries()]
    .map(([title, list], index) => ({ title, options: list, index }))
    .sort((a, b) => rank(a.title) - rank(b.title) || a.index - b.index)
    .map(({ title, options: list }) => ({ title, options: list }));
}

/** Readable summary of the answers, in step order, for the offer screen. */
export function describeAnswers(steps: QuestionStep[], answers: Answers): { title: string; value: string }[] {
  const lines: { title: string; value: string }[] = [];
  const label = (options: QuestionOption[] | undefined, id: string) => options?.find(o => o.id === id)?.label ?? id;
  const add = (title: string, options: QuestionOption[] | undefined, value: Answers[string] | undefined) => {
    if (Array.isArray(value)) {
      if (value.length) lines.push({ title, value: value.map(id => label(options, id)).join(', ') });
    } else if (typeof value === 'string' && value) {
      lines.push({ title, value: label(options, value) });
    }
  };
  for (const step of steps) {
    if (step.questions) {
      for (const q of step.questions) {
        const value = answers[q.id];
        if (typeof value === 'boolean') lines.push({ title: q.text, value: value ? 'Yes' : 'No' });
      }
    } else if (step.type === 'combined-step') {
      for (const section of step.sections ?? []) add(section.title, section.options, answers[section.id]);
    } else {
      add(step.title, step.options, answers[step.id]);
    }
  }
  return lines;
}

/** The laptop's "Battery Charge Cycles" answer (questionnaire step battery_cycles) for a count read off the device. */
export function batteryCycleBand(count: number): 'under_300' | '300_599' | '600_999' | '1000_plus' {
  if (count < 300) return 'under_300';
  if (count < 600) return '300_599';
  if (count < 1000) return '600_999';
  return '1000_plus';
}
