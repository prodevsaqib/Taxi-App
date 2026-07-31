import { useId } from "react";
import { C } from "../theme";

/** The signature animated route motif used across the marketing and app shells. */
export function RouteLine({
  w = 800,
  h = 260,
  dotColor = C.amber,
  lineColor = "rgba(139,147,166,0.35)",
  d,
  dur = "5s",
  pinA = C.cyan,
  pinB = C.coral,
  showPins = true,
}) {
  const pid = `rp-${useId().replace(/:/g, "")}`;
  const path =
    d ||
    `M40,${h - 40} C ${w * 0.28},${h * 0.15} ${w * 0.42},${h * 0.9} ${w * 0.62},${h * 0.4} S ${
      w - 60
    },${h * 0.55} ${w - 40},50`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <path
        id={pid}
        d={path}
        fill="none"
        stroke={lineColor}
        strokeWidth="2.5"
        strokeDasharray="1 10"
        strokeLinecap="round"
      />
      {showPins && (
        <>
          <circle cx="40" cy={h - 40} r="6" fill={pinA} />
          <circle cx="40" cy={h - 40} r="11" fill="none" stroke={pinA} strokeWidth="1.5" opacity="0.4" />
          <circle cx={w - 40} cy="50" r="6" fill={pinB} />
          <circle cx={w - 40} cy="50" r="11" fill="none" stroke={pinB} strokeWidth="1.5" opacity="0.4" />
        </>
      )}
      <circle r="5.5" fill={dotColor}>
        <animateMotion dur={dur} repeatCount="indefinite" rotate="auto">
          <mpath href={`#${pid}`} />
        </animateMotion>
      </circle>
    </svg>
  );
}

export function MiniRoute({ color = C.amber }) {
  const uid = `mp-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 120 28" width="64" height="16" aria-hidden="true">
      <path
        id={uid}
        d="M4,22 Q40,2 60,14 T116,6"
        fill="none"
        stroke="rgba(139,147,166,0.4)"
        strokeWidth="2"
        strokeDasharray="1 6"
        strokeLinecap="round"
      />
      <circle cx="4" cy="22" r="2.5" fill={C.cyan} />
      <circle cx="116" cy="6" r="2.5" fill={C.coral} />
      <circle r="3" fill={color}>
        <animateMotion dur="2.4s" repeatCount="indefinite" rotate="auto">
          <mpath href={`#${uid}`} />
        </animateMotion>
      </circle>
    </svg>
  );
}
