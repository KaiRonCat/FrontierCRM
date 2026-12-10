<script setup lang="ts">
import WidgetSettings from "./WidgetSettings.vue";

import type { DashboardWidget } from "./WidgetTypes";

defineProps<{
  widget: DashboardWidget | null;
}>();

const emit = defineEmits<{
  (event: "save", widget: DashboardWidget): void;
  (event: "delete", id: string): void;
  (event: "close"): void;
}>();
</script>

<template>
  <WidgetSettings
    :widget="widget"
    @save="emit('save', $event)"
    @delete="emit('delete', $event)"
    @close="emit('close')"
  />
</template>
