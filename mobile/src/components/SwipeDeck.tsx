import React, { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, StyleSheet, View } from 'react-native';
import { Text } from '@/components/typography';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, radius, shadow } from '@/theme';
import { tap } from './ui';

/** 'pass' sends the card to the back of the deck without recording anything. */
type FlingDir = 'left' | 'right' | 'up' | 'pass';

export interface SwipeDeckHandle {
  swipe: (dir: FlingDir) => void;
}

interface Props<T extends { id: string }> {
  items: T[];
  renderCard: (item: T) => React.ReactNode;
  onSwipe: (item: T, dir: 'left' | 'right' | 'up') => void;
  /** Called after the "pass" animation. The parent moves the item to the back of the deck. */
  onPass?: (item: T) => void;
  /** Pass for now: swipe the card down. Enables the swipe-down gesture. */
  passLabel?: string;
  /** A tap (not a drag) on the top card. */
  onTap?: (item: T) => void;
  /**
   * Turns on the swipe-up gesture. The card springs back and this is called, so the parent can ask for a note
   * first and then call `swipe('up')`.
   */
  onSuperRequest?: (item: T) => void;
  likeLabel: string;
  nopeLabel: string;
  superLabel?: string;
}

const VISIBLE = 3;

function SwipeDeckInner<T extends { id: string }>(props: Props<T>, ref: React.ForwardedRef<SwipeDeckHandle>) {
  const { items, renderCard, likeLabel, nopeLabel, superLabel, passLabel } = props;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const [width, setWidth] = useState(360);
  const [height, setHeight] = useState(560);
  const widthRef = useRef(360);
  const heightRef = useRef(560);
  const busy = useRef(false);
  const itemsRef = useRef(items);
  const propsRef = useRef(props);
  itemsRef.current = items;
  propsRef.current = props;
  const topId = items[0]?.id;

  // When the deck advances, snap the shared position back to centre before the next paint.
  useLayoutEffect(() => {
    x.value = 0;
    y.value = 0;
    busy.current = false;
  }, [topId, x, y]);

  const finish = useCallback((dir: FlingDir) => {
    const item = itemsRef.current[0];
    if (!item) return;
    if (dir === 'pass') propsRef.current.onPass?.(item);
    else propsRef.current.onSwipe(item, dir);
  }, []);

  const fling = useCallback(
    (dir: FlingDir) => {
      if (busy.current || !itemsRef.current[0]) return;
      // Passing the only card would leave it off screen (the top card would not change).
      if (dir === 'pass' && itemsRef.current.length < 2) return;
      busy.current = true;
      tap();
      if (dir === 'up') {
        y.value = withTiming(-heightRef.current * 1.3, { duration: 260 }, (finished) => {
          if (finished) scheduleOnRN(finish, dir);
        });
      } else if (dir === 'pass') {
        y.value = withTiming(heightRef.current * 1.3, { duration: 240 }, (finished) => {
          if (finished) scheduleOnRN(finish, dir);
        });
      } else {
        const target = (dir === 'right' ? 1 : -1) * widthRef.current * 1.5;
        x.value = withTiming(target, { duration: 260 }, (finished) => {
          if (finished) scheduleOnRN(finish, dir);
        });
      }
    },
    [x, y, finish],
  );

  useImperativeHandle(ref, () => ({ swipe: fling }), [fling]);

  const pan = useMemo(() => {
    const goesUp = (g: { dx: number; dy: number }) => !!propsRef.current.onSuperRequest && g.dy < 0 && Math.abs(g.dy) > Math.abs(g.dx);
    // Down = pass for now (not with a single card left: it would have nowhere to go).
    const goesDown = (g: { dx: number; dy: number }) => !!propsRef.current.onPass && itemsRef.current.length > 1 && g.dy > 0 && Math.abs(g.dy) > Math.abs(g.dx);
    const springBack = () => {
      x.value = withSpring(0, { damping: 14, stiffness: 180 });
      y.value = withSpring(0, { damping: 14, stiffness: 180 });
    };
    return PanResponder.create({
      // Claim the touch straight away: cards hold no buttons, and on web this stops the browser
      // from starting a text selection instead of a drag.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (busy.current) return;
        if (goesUp(g) || goesDown(g)) {
          x.value = g.dx * 0.3;
          y.value = g.dy;
        } else {
          x.value = g.dx;
          y.value = g.dy * 0.25;
        }
      },
      onPanResponderRelease: (_, g) => {
        if (busy.current) return;
        const w = widthRef.current;
        const h = heightRef.current;
        const top = itemsRef.current[0];
        if (goesUp(g) && (g.dy < -h * 0.18 || g.vy < -0.8)) {
          springBack();
          if (top) propsRef.current.onSuperRequest?.(top);
        } else if (goesDown(g) && (g.dy > h * 0.18 || g.vy > 0.8)) {
          fling('pass');
        } else if (Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8) {
          springBack();
          if (top) propsRef.current.onTap?.(top);
        } else if (g.dx > w * 0.28 || g.vx > 0.8) fling('right');
        else if (g.dx < -w * 0.28 || g.vx < -0.8) fling('left');
        else springBack();
      },
      onPanResponderTerminate: () => {
        x.value = withSpring(0);
        y.value = withSpring(0);
      },
    });
  }, [fling, x, y]);

  const topStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${interpolate(x.value, [-width, 0, width], [-16, 0, 16], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const likeStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, width * 0.25], [0, 1], Extrapolation.CLAMP) }));
  const nopeStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-width * 0.25, 0], [1, 0], Extrapolation.CLAMP) }));
  const superStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [-height * 0.18, -height * 0.04], [1, 0], Extrapolation.CLAMP) }));
  const passStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [height * 0.04, height * 0.18], [0, 1], Extrapolation.CLAMP) }));
  const secondStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(x.value) + Math.abs(y.value), [0, width * 0.4], [0, 1], Extrapolation.CLAMP);
    return { transform: [{ scale: 0.95 + 0.05 * p }, { translateY: 14 - 14 * p }] };
  });
  const thirdStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(x.value) + Math.abs(y.value), [0, width * 0.4], [0, 1], Extrapolation.CLAMP);
    return { transform: [{ scale: 0.9 + 0.05 * p }, { translateY: 28 - 14 * p }] };
  });

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
    heightRef.current = e.nativeEvent.layout.height;
    setWidth(e.nativeEvent.layout.width);
    setHeight(e.nativeEvent.layout.height);
  };

  const visible = items.slice(0, VISIBLE);

  return (
    <View style={styles.deck} onLayout={onLayout}>
      {visible
        .map((item, i) => {
          const isTop = i === 0;
          const style = isTop ? topStyle : i === 1 ? secondStyle : thirdStyle;
          return (
            <Animated.View
              key={item.id}
              style={[styles.card, shadow.card, style, { zIndex: VISIBLE - i }]}
              pointerEvents={isTop ? 'auto' : 'none'}
              {...(isTop ? pan.panHandlers : {})}
            >
              {renderCard(item)}
              {isTop ? (
                <>
                  <Animated.View style={[styles.stamp, styles.stampLike, likeStyle]} pointerEvents="none">
                    <Text style={[styles.stampText, { color: colors.green }]}>{likeLabel}</Text>
                  </Animated.View>
                  <Animated.View style={[styles.stamp, styles.stampNope, nopeStyle]} pointerEvents="none">
                    <Text style={[styles.stampText, { color: colors.red }]}>{nopeLabel}</Text>
                  </Animated.View>
                  {props.onSuperRequest && superLabel ? (
                    <Animated.View style={[styles.stamp, styles.stampSuper, superStyle]} pointerEvents="none">
                      <Text style={[styles.stampText, { color: colors.amber }]}>{superLabel}</Text>
                    </Animated.View>
                  ) : null}
                  {props.onPass && passLabel ? (
                    <Animated.View style={[styles.stamp, styles.stampPass, passStyle]} pointerEvents="none">
                      <Text style={[styles.stampText, { color: colors.textDim }]}>{passLabel}</Text>
                    </Animated.View>
                  ) : null}
                </>
              ) : null}
            </Animated.View>
          );
        })
        .reverse()}
    </View>
  );
}

export const SwipeDeck = forwardRef(SwipeDeckInner) as <T extends { id: string }>(
  p: Props<T> & { ref?: React.Ref<SwipeDeckHandle> },
) => React.ReactElement;

const styles = StyleSheet.create({
  deck: { flex: 1, marginHorizontal: 16, marginTop: 4, marginBottom: 6 },
  card: { ...StyleSheet.absoluteFill, borderRadius: radius.xl, userSelect: 'none' },
  stamp: {
    position: 'absolute',
    top: 26,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 3,
    borderRadius: 10,
    backgroundColor: 'rgba(11,11,13,0.55)',
  },
  stampLike: { left: 20, borderColor: colors.green, transform: [{ rotate: '-12deg' }] },
  stampNope: { right: 20, borderColor: colors.red, transform: [{ rotate: '12deg' }] },
  stampSuper: { alignSelf: 'center', top: 70, borderColor: colors.amber },
  stampPass: { alignSelf: 'center', top: undefined, bottom: 40, borderColor: colors.textDim },
  stampText: { fontSize: 22, fontWeight: '900', letterSpacing: 2 },
});
