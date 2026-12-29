<script setup>
import { computed, ref } from "vue";
import { ArrowUpRight, Circle, CircleCheck } from "@lucide/vue";

const props = defineProps({ tasks: Array });
const done = ref(false);
const filtered = computed(() =>
  props.tasks.filter((task) => task.done === done.value),
);
</script>

<template>
  <section class="tasks">
    <p>
      Follow a task to its original checklist. Update the Markdown there to
      change its status.
    </p>
    <div class="filters">
      <button
        v-for="value in [false, true]"
        :key="String(value)"
        :aria-pressed="done === value"
        @click="done = value"
      >
        {{ value ? "Completed" : "Open" }} ·
        {{ tasks.filter((t) => t.done === value).length }}
      </button>
    </div>
    <p v-if="!filtered.length">No {{ done ? "completed" : "open" }} tasks.</p>
    <a v-for="(task, i) in filtered" :key="i" :href="task.href">
      <component
        :is="done ? CircleCheck : Circle"
        :size="18"
        :class="{ done }"
      />
      <div>
        {{ task.text
        }}<small>{{ task.title }} <ArrowUpRight :size="14" /></small>
      </div>
    </a>
  </section>
</template>
