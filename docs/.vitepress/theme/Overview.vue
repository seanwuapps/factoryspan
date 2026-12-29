<script setup>
import {
  ArrowRight,
  ArrowUpRight,
  Factory,
  SlidersHorizontal,
  Cable,
  Inbox,
  BrainCircuit,
  ShieldCheck,
  ListChecks,
} from "@lucide/vue";
import Assembly from "./Assembly.vue";

defineProps({ open: Number });
const guides = [
  [
    Factory,
    "Factories & revisions",
    "See how a run gets its version of a factory.",
    "factories",
  ],
  [
    SlidersHorizontal,
    "Operations & recovery",
    "Set up a console, manage storage and restore a backup.",
    "operations",
  ],
  [
    Cable,
    "Connectors & bindings",
    "Choose providers for tickets, code and AI.",
    "connectors",
  ],
  [
    Inbox,
    "Intake & diagnostics",
    "Trace a webhook or simulate a ticket.",
    "intake",
  ],
  [
    BrainCircuit,
    "Triage & inference",
    "Select a model or CLI and interpret the outcome.",
    "triage",
  ],
  [
    ShieldCheck,
    "Factory permissions",
    "Explore approval flows and scenarios to test.",
    "permissions",
  ],
];
</script>

<template>
  <div class="overview">
    <section class="hero">
      <Assembly />
      <div class="intro">
        <div class="eyebrow">Software factory</div>
        <h1>Knowledge base</h1>
        <p>
          Set up your factory, follow a ticket from intake to triage and explore
          what’s planned next.
        </p>
        <div class="actions">
          <a href="/docs/wiki/operations.html#first-run"
            >Get started <ArrowRight :size="17"
          /></a>
          <a href="/docs/wiki/">Browse questions <ArrowUpRight :size="16" /></a>
        </div>
      </div>
    </section>
    <div class="section-head">
      <h2>Factory guides</h2>
      <a href="/tasks.html"
        ><ListChecks :size="17" /> {{ open }} open TODOs <ArrowRight :size="15"
      /></a>
    </div>
    <div class="guides">
      <a
        v-for="[icon, title, description, slug] in guides"
        :key="slug"
        :href="'/docs/wiki/' + slug + '.html'"
      >
        <component :is="icon" :size="24" :stroke-width="1.8" />
        <ArrowUpRight class="arrow" :size="17" />
        <h3>{{ title }}</h3>
        <p>{{ description }}</p>
      </a>
    </div>
    <div class="quick">
      <a href="/docs/wiki/roadmap.html"
        >Execution roadmap <ArrowRight :size="15"
      /></a>
      <a href="/docs/wiki/evidence.html"
        >Verification &amp; open questions <ArrowRight :size="15"
      /></a>
      <a href="/docs/wiki/log.html">Change log <ArrowRight :size="15" /></a>
    </div>
  </div>
</template>
