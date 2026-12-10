<script setup lang="ts">
import "./Contacts.css";

interface Contact {
  id: string;
  name?: string;
  role?: string;
  mobile?: string | null;
}

defineProps<{
  contacts: Contact[];
  disabled?: boolean;
}>();

const emit = defineEmits<{
  (
    e: "update-field",
    id: string,
    field: "name" | "role" | "mobile",
    value: string
  ): void;
}>();

function updateField(
  id: string,
  field: "name" | "role" | "mobile",
  event: Event
): void {
  emit(
    "update-field",
    id,
    field,
    (event.target as HTMLInputElement).value
  );
}
</script>

<template>
  <section class="contacts">
    <div
      v-if="contacts.length === 0"
      class="contacts-empty"
    >
      担当者情報は登録されていません。
    </div>

    <div v-else class="contacts-list">
      <article
        v-for="contact in contacts"
        :key="contact.id"
        class="contact-card"
      >
        <label class="contact-field">
          <span class="contact-label">氏名</span>
          <input
            class="contact-value"
            :value="contact.name ?? ''"
            :disabled="disabled"
            maxlength="255"
            @input="updateField(contact.id, 'name', $event)"
          />
        </label>

        <label class="contact-field">
          <span class="contact-label">役職・担当</span>
          <input
            class="contact-value"
            :value="contact.role ?? ''"
            :disabled="disabled"
            maxlength="255"
            @input="updateField(contact.id, 'role', $event)"
          />
        </label>

        <label class="contact-field">
          <span class="contact-label">携帯電話</span>
          <input
            class="contact-value"
            type="tel"
            :value="contact.mobile ?? ''"
            :disabled="disabled"
            maxlength="50"
            @input="updateField(contact.id, 'mobile', $event)"
          />
        </label>
      </article>
    </div>
  </section>
</template>
