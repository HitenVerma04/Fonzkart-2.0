// A highlight that slides from the old choice to the new one in a row of tabs (the Partner app's stage bar and bottom
// bar). Each tab reports where it sits (`onLayout(i)`); the pill springs to the chosen tab's place and width. The first
// placement is instant, so nothing slides in when a screen opens.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

type Box = { x: number; y: number; width: number; height: number };

export function useSlidingPill(index: number) {
  const [boxes, setBoxes] = useState<Record<number, Box>>({});
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const box = boxes[index];

  useEffect(() => {
    if (!box) return;
    if (!placed.current) {
      placed.current = true;
      x.setValue(box.x);
      width.setValue(box.width);
      return;
    }
    const spring = { speed: 16, bounciness: 5, useNativeDriver: false } as const;
    Animated.parallel([
      Animated.spring(x, { toValue: box.x, ...spring }),
      Animated.spring(width, { toValue: box.width, ...spring }),
    ]).start();
  }, [box, x, width]);

  const onLayout = useCallback((i: number) => (e: LayoutChangeEvent) => {
    const { x: bx, y, width: w, height } = e.nativeEvent.layout;
    setBoxes(prev => {
      const p = prev[i];
      return p && p.x === bx && p.y === y && p.width === w && p.height === height ? prev : { ...prev, [i]: { x: bx, y, width: w, height } };
    });
  }, []);

  /** Put this on an Animated.View drawn before the tabs (under them), with your own colour and corners. */
  const pillStyle: StyleProp<ViewStyle> = box
    ? { position: 'absolute', left: 0, top: box.y, height: box.height, width: width as unknown as number, transform: [{ translateX: x as unknown as number }] }
    : { display: 'none' };

  return { onLayout, pillStyle };
}
