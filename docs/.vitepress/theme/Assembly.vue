<script setup>
// Same 2:1 isometric grid as the console's assembly line.
const steel = ["#e9edf5", "#a2aec0", "#718099"];
const orange = ["#ffad64", "#ff7535", "#c6451a"];
const dark = ["#697991", "#404c61", "#2b3343"];
function block(x, y, w, d, h, palette) {
  return [
    [
      palette[0],
      "M" +
        x +
        " " +
        y +
        "l" +
        w +
        " " +
        w / 2 +
        "l" +
        -d +
        " " +
        d / 2 +
        "l" +
        -w +
        " " +
        -w / 2 +
        "Z",
    ],
    [
      palette[1],
      "M" +
        (x - d) +
        " " +
        (y + d / 2) +
        "l" +
        w +
        " " +
        w / 2 +
        "v" +
        h +
        "l" +
        -w +
        " " +
        -w / 2 +
        "Z",
    ],
    [
      palette[2],
      "M" +
        (x + w - d) +
        " " +
        (y + w / 2 + d / 2) +
        "l" +
        d +
        " " +
        -d / 2 +
        "v" +
        h +
        "l" +
        -d +
        " " +
        d / 2 +
        "Z",
    ],
  ];
}
const conveyor = [
  block(160, 164, 32, 85, 52, dark),
  block(430, 299, 32, 85, 52, dark),
  block(90, 85, 390, 100, 32, steel),
  ...Array.from({ length: 19 }, (_, i) =>
    block(92 + i * 21, 78 + i * 10.5, 12, 98, 6, dark),
  ),
].flat();
const machine = [
  block(267, 36, 87, 155, 47, orange),
  block(267, 83, 87, 22, 106, steel),
  block(134, 149.5, 87, 22, 134, steel),
  block(162, 174, 33, 13, 43, dark),
  block(226, 30, 47, 48, 35, dark),
  block(225, 20, 30, 30, 18, orange),
].flat();
</script>

<template>
  <svg
    class="assembly"
    viewBox="-25 -5 615 430"
    aria-hidden="true"
    stroke="#101723"
    stroke-width="2.5"
    stroke-linejoin="round"
  >
    <path d="M10 200l389 194 165-82-389-194Z" fill="#0b0f19" opacity=".55" />
    <path v-for="[fill, d] in conveyor" :key="d" :d="d" :fill="fill" />
    <ellipse
      v-for="i in 18"
      :key="i"
      :cx="i * 21 - 13"
      :cy="142 + i * 10.5"
      rx="5"
      ry="7"
      fill="#525e72"
    />
    <path v-for="[fill, d] in machine" :key="d" :d="d" :fill="fill" />
    <circle cx="160" cy="202" r="5" fill="#89efba" />
    <circle cx="174" cy="209" r="5" fill="#ffae61" />
    <path d="M127 247l44 22m-44-15l44 22m-44-15l44 22" stroke-width="3" />
    <g
      v-for="i in [0, 1, 2]"
      :key="i"
      :transform="'translate(' + (350 + i * 90) + ' ' + (164 + i * 45) + ')'"
    >
      <path
        v-for="[fill, d] in block(0, 0, 64, 64, 59, i === 0 ? orange : steel)"
        :key="d"
        :fill="fill"
        :d="d"
      />
      <path d="M23 11.5l-64 32v20l15 7.5v-20l64-32Z" fill="#fff0d6" />
      <path d="M12 78l34-17v19l-34 17Z" fill="white" />
    </g>
  </svg>
</template>
