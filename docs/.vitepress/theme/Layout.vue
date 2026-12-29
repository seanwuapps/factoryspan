<script setup>
import { useData } from "vitepress";
import DefaultTheme from "vitepress/theme";
import { Cog, Link2, ArrowUpRight } from "@lucide/vue";
import Overview from "./Overview.vue";
import Tasks from "./Tasks.vue";

const { frontmatter: meta } = useData();
</script>

<template>
  <DefaultTheme.Layout>
    <template #nav-bar-title-before
      ><Cog class="brand-cog" :stroke-width="2.7" :size="29"
    /></template>
    <template #nav-bar-title-after><span class="wiki-tag">WIKI</span></template>
    <template #doc-before>
      <Overview v-if="meta.home" :open="meta.open" />
      <span
        v-else-if="meta.status"
        class="decision"
        :data-status="meta.status"
        >{{ meta.status }}</span
      >
    </template>
    <template #doc-footer-before>
      <Tasks v-if="meta.tasks" :tasks="meta.tasks" />
      <section v-if="meta.backlinks?.length" class="backlinks">
        <h2><Link2 :size="18" /> Linked from</h2>
        <a v-for="link in meta.backlinks" :key="link.href" :href="link.href">
          {{ link.title }} <ArrowUpRight :size="15" />
        </a>
      </section>
    </template>
  </DefaultTheme.Layout>
</template>
