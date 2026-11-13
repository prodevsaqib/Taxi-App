import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Rect } from 'react-native-svg';

import type { LatLng } from '../lib/geo';
import { colors } from '../lib/theme';

type Props = {
  pickup?: LatLng | null;
  dropoff?: LatLng | null;
  /** Full planned route (drawn faded). */
  route?: LatLng[];
  /** Travelled / highlighted part of the route. */
  activeRoute?: LatLng[];
  car?: { point: LatLng; heading: number } | null;
  /** Extra points to keep in view (e.g. the driver's start). */
  fit?: LatLng[];
  /** If set, frame only these points (e.g. driver + pickup while the driver approaches). */
  focus?: LatLng[];
  height?: number | `${number}%`;
  style?: object;
};

/**
 * A lightweight, key-free illustrated city map drawn with SVG.
 * It positions real coordinates on a stylised street grid so the app runs
 * anywhere with no map API key. Swap for react-native-maps + a provider key in production.
 */
export default function CityMap({ pickup, dropoff, route, activeRoute, car, fit = [], focus, height = 260, style }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) =>
    setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const view = useMemo(() => {
    const pts = (focus?.length ? [...focus] : [pickup, dropoff, car?.point, ...fit].filter(Boolean)) as LatLng[];
    if (!pts.length) pts.push({ lat: 51.5074, lng: -0.1278 });
    const lats = pts.map((p) => p.lat);
    const lngs = pts.map((p) => p.lng);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const k = Math.cos((midLat * Math.PI) / 180);
    // Work in "x = lng * k, y = lat" so distances look right.
    let minX = Math.min(...lngs) * k;
    let maxX = Math.max(...lngs) * k;
    let minY = Math.min(...lats);
    let maxY = Math.max(...lats);
    const minSpan = 0.012;
    if (maxX - minX < minSpan) {
      const c = (maxX + minX) / 2;
      minX = c - minSpan / 2;
      maxX = c + minSpan / 2;
    }
    if (maxY - minY < minSpan) {
      const c = (maxY + minY) / 2;
      minY = c - minSpan / 2;
      maxY = c + minSpan / 2;
    }
    return { minX, maxX, minY, maxY, k };
  }, [pickup, dropoff, car?.point, fit, focus]);

  const { w, h } = size;
  const pad = 44;
  const spanX = view.maxX - view.minX;
  const spanY = view.maxY - view.minY;
  const scale = w && h ? Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY) : 1;
  const cx = (view.minX + view.maxX) / 2;
  const cy = (view.minY + view.maxY) / 2;

  const project = (p: LatLng) => ({
    x: w / 2 + (p.lng * view.k - cx) * scale,
    y: h / 2 - (p.lat - cy) * scale,
  });
  const unprojectX = (x: number) => (x - w / 2) / scale + cx; // in lng*k units
  const unprojectY = (y: number) => cy - (y - h / 2) / scale; // in lat units

  const streets = useMemo(() => {
    if (!w || !h) return null;
    // Street spacing in world units, chosen so there are ~10 streets across the view.
    const worldW = w / scale;
    const raw = worldW / 10;
    const step = Math.pow(2, Math.round(Math.log2(raw)));
    const x0 = Math.floor(unprojectX(0) / step) * step;
    const x1 = unprojectX(w);
    const y1 = Math.floor(unprojectY(h) / step) * step;
    const y0 = unprojectY(0);
    const lines: React.ReactNode[] = [];
    const parks: React.ReactNode[] = [];
    const toX = (wx: number) => w / 2 + (wx - cx) * scale;
    const toY = (wy: number) => h / 2 - (wy - cy) * scale;
    const hash = (a: number, b: number) => {
      const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    for (let gx = x0; gx < x1 + step; gx += step) {
      for (let gy = y1; gy < y0 + step; gy += step) {
        const i = Math.round(gx / step);
        const j = Math.round(gy / step);
        if (hash(i, j) > 0.93) {
          parks.push(
            <Rect key={`p${i}_${j}`} x={toX(gx) + 3} y={toY(gy + step) + 3} width={step * scale - 6} height={step * scale - 6} rx={6} fill={colors.mapPark} />,
          );
        }
      }
    }
    for (let gx = x0; gx < x1 + step; gx += step) {
      const major = Math.round(gx / step) % 4 === 0;
      lines.push(<Line key={`x${gx}`} x1={toX(gx)} y1={0} x2={toX(gx)} y2={h} stroke={colors.mapRoad} strokeWidth={major ? 7 : 3} />);
    }
    for (let gy = y1; gy < y0 + step; gy += step) {
      const major = Math.round(gy / step) % 4 === 0;
      lines.push(<Line key={`y${gy}`} x1={0} y1={toY(gy)} x2={w} y2={toY(gy)} stroke={colors.mapRoad} strokeWidth={major ? 7 : 3} />);
    }
    // A meandering river through central London latitudes, when in view.
    let river = '';
    for (let x = -10; x <= w + 10; x += 10) {
      const lng = unprojectX(x) / view.k;
      const lat = 51.5055 + 0.006 * Math.sin(lng * 40) + 0.003 * Math.cos(lng * 95);
      const y = toY(lat);
      river += `${x === -10 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
    }
    return { lines, parks, river };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, scale, cx, cy, view.k]);

  const toPts = (r: LatLng[]) =>
    r
      .map(project)
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');

  const pu = pickup && w ? project(pickup) : null;
  const dr = dropoff && w ? project(dropoff) : null;
  const cr = car && w ? project(car.point) : null;

  return (
    <View style={[styles.wrap, { height }, style]} onLayout={onLayout}>
      {w > 0 && streets && (
        <Svg width={w} height={h}>
          <Rect x={0} y={0} width={w} height={h} fill={colors.mapLand} />
          {streets.parks}
          <Path d={streets.river} stroke={colors.mapWater} strokeWidth={Math.max(10, 0.0025 * scale)} fill="none" strokeLinecap="round" />
          {streets.lines}
          {route && route.length > 1 && (
            <Polyline points={toPts(route)} stroke={colors.ink} strokeOpacity={0.25} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {activeRoute && activeRoute.length > 1 && (
            <Polyline points={toPts(activeRoute)} stroke={colors.ink} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {pu && (
            <G>
              <Circle cx={pu.x} cy={pu.y} r={14} fill={colors.pickup} opacity={0.18} />
              <Circle cx={pu.x} cy={pu.y} r={7} fill={colors.pickup} stroke="#fff" strokeWidth={3} />
            </G>
          )}
          {dr && <Rect x={dr.x - 7} y={dr.y - 7} width={14} height={14} fill={colors.dropoff} stroke="#fff" strokeWidth={3} />}
        </Svg>
      )}
      {cr && car && (
        <View style={[styles.car, { left: cr.x - 17, top: cr.y - 17, transform: [{ rotate: `${car.heading - 45}deg` }] }]}>
          <Ionicons name="navigate" size={18} color={colors.amber} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', overflow: 'hidden', backgroundColor: colors.mapLand },
  car: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
});
