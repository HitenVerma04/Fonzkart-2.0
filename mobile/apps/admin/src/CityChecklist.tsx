// Choose every city a partner is responsible for: a checklist of every city (tick a city to add it, tick again to take
// it off) with the chosen cities as chips on top. Every city stays listed: not searching, the chosen ones come first,
// then A to Z under letter headings; while typing, the matches move to the top, best first (the name, the start of a
// word, another name such as Bengaluru for Bangalore, a small typo), with the typed letters highlighted, and all the
// other cities below them. One chosen city is the partner's main city (shown first everywhere, and the one older
// screens and the website show); tap "Make main" to change it. Cities this person may not change (another zonal
// head's) are shown ticked and greyed out.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import type { City } from '@fonzkart/api';
import { Button, KeyboardLift, SearchField, font, makeStyles, radius, spacing, useColors } from '@fonzkart/ui';
import { matchCity, type CityMatch } from './citySearch';

/** One line of the list: a heading (chosen, matches, a letter) or a city. */
type Row =
  | { kind: 'head'; key: string; label: string; note?: string }
  | { kind: 'city'; key: string; city: City; match?: CityMatch; dim?: boolean };

export function CityChecklist({ visible, title, cities, initial, initialMain, locked = [], onSave, onClose, saveLabel = 'Save cities' }: {
  visible: boolean;
  title: string;
  /** The cities that can be chosen. */
  cities: City[];
  /** The cities chosen now, main city first. */
  initial: string[];
  initialMain?: string | null;
  /** Chosen cities this person cannot change (shown ticked, greyed out). */
  locked?: City[];
  onSave: (cityIds: string[], mainCityId: string | undefined) => void;
  onClose: () => void;
  saveLabel?: string;
}) {
  const styles = useStyles();
  const [chosen, setChosen] = useState<string[]>([]);
  const [main, setMain] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  // Chosen-first order is taken when the sheet opens or the search changes, not on every tick, so a city never jumps
  // away under the finger that ticked it.
  const [pinned, setPinned] = useState<string[]>([]);
  const listRef = useRef<FlatList<Row>>(null);

  useEffect(() => {
    if (!visible) return;
    setChosen(initial);
    setPinned(initial);
    setMain(initialMain ?? initial[0]);
    setQuery('');
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPinned(chosen);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const lockedIds = useMemo(() => new Set(locked.map(c => c.id)), [locked]);
  const all = useMemo(() => {
    const byId = new Map<string, City>();
    for (const c of [...locked, ...cities]) byId.set(c.id, c);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [cities, locked]);
  const nameOf = (id: string) => all.find(c => c.id === id)?.name ?? 'Unknown city';

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const q = query.trim();
    if (q) {
      const scored = all.map(city => ({ city, match: matchCity(city.name, q) }));
      const hits = scored.filter(s => s.match.score > 0)
        .sort((a, b) => b.match.score - a.match.score || a.city.name.localeCompare(b.city.name));
      const rest = scored.filter(s => s.match.score === 0);
      out.push(hits.length
        ? { kind: 'head', key: 'h-matches', label: `Matches · ${hits.length}` }
        : { kind: 'head', key: 'h-matches', label: 'No match', note: `No city matches "${q}". All cities are listed below.` });
      hits.forEach(h => out.push({ kind: 'city', key: h.city.id, city: h.city, match: h.match }));
      if (rest.length) out.push({ kind: 'head', key: 'h-rest', label: `Other cities · ${rest.length}` });
      rest.forEach(r => out.push({ kind: 'city', key: r.city.id, city: r.city, dim: hits.length > 0 }));
      return out;
    }
    const first = all.filter(c => pinned.includes(c.id));
    if (first.length) {
      out.push({ kind: 'head', key: 'h-chosen', label: `Chosen · ${first.length}` });
      first.forEach(c => out.push({ kind: 'city', key: c.id, city: c }));
    }
    let letter = '';
    for (const c of all.filter(c => !pinned.includes(c.id))) {
      const initialLetter = c.name.charAt(0).toUpperCase();
      if (initialLetter !== letter) {
        letter = initialLetter;
        out.push({ kind: 'head', key: `h-${initialLetter}`, label: initialLetter });
      }
      out.push({ kind: 'city', key: c.id, city: c });
    }
    return out;
  }, [all, query, pinned]);
  const sticky = useMemo(() => rows.flatMap((r, i) => (r.kind === 'head' ? [i] : [])), [rows]);

  const toggle = (id: string) => {
    if (lockedIds.has(id)) return;
    setChosen(now => {
      const next = now.includes(id) ? now.filter(x => x !== id) : [...now, id];
      setMain(m => (m && next.includes(m) ? m : next[0]));
      return next;
    });
  };
  const changed = chosen.length !== initial.length || chosen.some(id => !initial.includes(id)) || (main ?? initial[0]) !== (initialMain ?? initial[0]);
  const ordered = main && chosen.includes(main) ? [main, ...chosen.filter(id => id !== main)] : chosen;

  /** The city's name with the typed letters in bold green. */
  const nameText = (city: City, match?: CityMatch) => {
    const h = match?.highlight;
    const paused = city.isActive === false ? ' (paused)' : '';
    if (!h) return <Text style={styles.name} numberOfLines={1}>{city.name}{paused}</Text>;
    return (
      <Text style={styles.name} numberOfLines={1}>
        {city.name.slice(0, h.start)}
        <Text style={styles.hit}>{city.name.slice(h.start, h.end)}</Text>
        {city.name.slice(h.end)}{paused}
      </Text>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet">
      <KeyboardLift popup>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          <View style={styles.top}>
            <Text style={styles.count}>
              {chosen.length ? `${chosen.length} cit${chosen.length === 1 ? 'y' : 'ies'} chosen` : 'No city chosen yet'}
            </Text>
            {ordered.length ? (
              <View style={styles.chips}>
                {ordered.map(id => (
                  <Pressable key={id} onPress={() => toggle(id)} disabled={lockedIds.has(id)} accessibilityRole="button"
                    accessibilityLabel={`${nameOf(id)}${id === main ? ', main city' : ''}. Tap to remove`}
                    style={[styles.chip, id === main && styles.chipMain]}>
                    <Text style={[styles.chipText, id === main && styles.chipTextMain]}>
                      {id === main ? '★ ' : ''}{nameOf(id)}{lockedIds.has(id) ? '' : '  ✕'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <SearchField placeholder={`Search ${all.length} cities, e.g. Bengaluru`} value={query} onChangeText={setQuery} />
          </View>
          <FlatList automaticallyAdjustKeyboardInsets
            ref={listRef}
            data={rows}
            keyExtractor={r => r.key}
            extraData={[chosen, main]}
            stickyHeaderIndices={sticky}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={styles.empty}>No cities yet. Add them on the Cities page.</Text>}
            renderItem={({ item }) => {
              if (item.kind === 'head') {
                return (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>{item.label}</Text>
                    {item.note ? <Text style={styles.sectionNote}>{item.note}</Text> : null}
                  </View>
                );
              }
              const c = item.city;
              const on = chosen.includes(c.id);
              const isLocked = lockedIds.has(c.id);
              const pincodes = c.pincodes?.length ?? 0;
              const via = item.match?.via;
              return (
                <Pressable onPress={() => toggle(c.id)} disabled={isLocked} accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: isLocked }}
                  accessibilityLabel={via ? `${c.name}, also called ${via}` : c.name}
                  style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && styles.rowPressed, isLocked && styles.rowLocked, item.dim && !on && styles.rowDim]}>
                  <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
                  <View style={styles.flex}>
                    {nameText(c, item.match)}
                    <Text style={styles.detail} numberOfLines={1}>
                      {isLocked
                        ? 'Managed by another zonal head'
                        : [via ? `Also called ${via}` : null, `${pincodes} pincode${pincodes === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {on && !isLocked ? (
                    c.id === main
                      ? <Text style={styles.mainTag}>★ Main</Text>
                      : <Pressable onPress={() => setMain(c.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Make ${c.name} the main city`}
                          style={styles.makeMainButton}>
                          <Text style={styles.makeMain}>Make main</Text>
                        </Pressable>
                  ) : null}
                </Pressable>
              );
            }}
          />
          <View style={styles.foot}>
            <Text style={styles.hint}>The main city (★) is shown first and on the website. Pincodes of a city you take off leave the partner's service areas.</Text>
            <Button title={saveLabel} disabled={!changed} onPress={() => onSave(ordered, main)} />
          </View>
        </View>
      </KeyboardLift>
    </Modal>
  );
}

const useStyles = makeStyles(colors => ({
  sheet: { flex: 1, backgroundColor: colors.background },
  head: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, padding: spacing.lg,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { fontSize: font.heading, fontWeight: '800', color: colors.navy, flex: 1 },
  close: { fontSize: font.body, fontWeight: '700', color: colors.green },
  top: { padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  count: { fontSize: font.small, fontWeight: '800', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.greenBorder, backgroundColor: colors.greenSoft, paddingHorizontal: 12, paddingVertical: 6 },
  chipMain: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { fontSize: font.small, fontWeight: '700', color: colors.text },
  chipTextMain: { color: colors.white },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.xs },
  section: { backgroundColor: colors.background, paddingTop: spacing.sm, paddingBottom: 4, gap: 2 },
  sectionLabel: { fontSize: font.tiny, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  sectionNote: { fontSize: font.small, color: colors.muted },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 12, minHeight: 56,
  },
  rowOn: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  rowPressed: { opacity: 0.75 },
  rowLocked: { opacity: 0.55 },
  rowDim: { opacity: 0.6 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.green, borderColor: colors.green },
  tick: { color: colors.white, fontWeight: '900', fontSize: 14 },
  flex: { flex: 1, minWidth: 0 },
  name: { fontSize: font.body, fontWeight: '700', color: colors.text },
  hit: { color: colors.green, fontWeight: '900' },
  detail: { fontSize: font.tiny, color: colors.muted },
  mainTag: { fontSize: font.tiny, fontWeight: '800', color: colors.green, textTransform: 'uppercase' },
  makeMainButton: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.greenBorder, paddingHorizontal: 10, paddingVertical: 4 },
  makeMain: { fontSize: font.tiny, fontWeight: '800', color: colors.green },
  empty: { fontSize: font.body, color: colors.muted, textAlign: 'center', padding: spacing.xl },
  foot: { padding: spacing.lg, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  hint: { fontSize: font.tiny, color: colors.muted },
}));
