import React from "react";
import { Cog } from "lucide-react";

export function Brand() {
  return (
    <div className="brand">
      <Cog size={32} strokeWidth={2.7} />
      <span>
        Spinning Cogs
        {import.meta.env.DEV && <small>Development</small>}
      </span>
    </div>
  );
}

// Axonometric assembly line. All faces share the same 2:1 grid.
function Block({ x, y, w, d, h, top, left, right }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <path
        d={`M0 0 l${w} ${w / 2} l${-d} ${d / 2} l${-w} ${-w / 2}Z`}
        fill={top}
      />
      <path
        d={`M${-d} ${d / 2}l${w} ${w / 2}v${h}l${-w} ${-w / 2}Z`}
        fill={left}
      />
      <path
        d={`M${w} ${w / 2}l${-d} ${d / 2}v${h}l${d} ${-d / 2}Z`}
        fill={right}
      />
    </g>
  );
}
const steel = { top: "#dddfe1", left: "#a4a9b5", right: "#757e91" };
const orange = { top: "#ffae61", left: "#fb7336", right: "#c74c21" };
const graphite = { top: "#646c7b", left: "#404858", right: "#292e3b" };
export function Assembly() {
  return (
    <svg
      className="assembly"
      viewBox="0 0 640 420"
      stroke="#161a22"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <g opacity=".32" stroke="#778193" strokeWidth=".7">
        {Array.from({ length: 31 }, (_, i) => (
          <path
            key={i}
            d={`M-50 ${-400 + 30 * i}l750 375M-50 ${-60 + 30 * i}l750 -375`}
          />
        ))}
      </g>
      <path d="M10 200l389 194 224-112-380-190Z" fill="#10141d" opacity=".6" />
      {[60, 330].map((x) => (
        <Block
          key={x}
          x={100 + x}
          y={134 + x / 2}
          w={32}
          d={85}
          h={52}
          {...graphite}
        />
      ))}
      <Block x={90} y={85} w={390} d={100} h={32} {...steel} />
      {Array.from({ length: 19 }, (_, i) => (
        <Block
          key={i}
          x={95 + i * 20}
          y={81 + i * 10}
          w={13}
          d={94}
          h={6}
          {...graphite}
        />
      ))}
      {Array.from({ length: 18 }, (_, i) => (
        <ellipse
          key={i}
          cx={8 + i * 21}
          cy={153 + i * 10.5}
          rx={5}
          ry={7}
          fill="#52586a"
        />
      ))}
      <Block x={267} y={36} w={87} d={155} h={47} {...orange} />
      <Block x={267} y={83} w={87} d={22} h={106} {...steel} />
      <Block x={134} y={149.5} w={87} d={22} h={134} {...steel} />
      <Block x={162} y={174} w={33} d={13} h={43} {...graphite} />
      <circle cx={160} cy={202} r={5} fill="#89efba" />
      <circle cx={174} cy={209} r={5} fill="#ffae61" />
      <Block x={226} y={30} w={47} d={48} h={35} {...graphite} />
      <Block x={225} y={20} w={30} d={30} h={18} {...orange} />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M127 ${247 + i * 7}l44 22`} strokeWidth={3} />
      ))}
      {[0, 1, 2].map((i) => {
        const x = 350 + 90 * i,
          y = 164 + i * 45;
        return (
          <g key={i}>
            <Block
              x={x}
              y={y}
              w={64}
              d={64}
              h={59}
              {...(i === 0 ? orange : steel)}
            />
            <path
              d={`M${x + 23} ${y + 11.5}l-64 32v20l15 7.5v-20l64-32Z`}
              fill="#fff0d6"
            />
            <path d={`M${x + 12} ${y + 78}l34 -17v19l-34 17Z`} fill="#fff" />
          </g>
        );
      })}
    </svg>
  );
}
