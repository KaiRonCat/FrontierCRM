<script setup lang="ts">
import "./Contacts.css";

interface Contact {
  id: string;
  name?: string;
  role?: string;
  mobile?: string | null;
}

const props = defineProps<{
  contacts: Contact[];
}>();

const displayValue = (value?: string | null): string => {
  return value || "—";
};
</script>

<template>
  <section class="contacts">
    <div class="contacts-header">
      <div>
        <h3>会社担当者</h3>
        <p class="contacts-description">
          この会社に登録されている担当者情報です。
        </p>
      </div>
      <span class="contacts-count">
        {{ props.contacts.length }} 名
      </span>
    </div>

    <div v-if="props.contacts.length === 0" class="contacts-empty">
      担当者情報は登録されていません。
    </div>

    <div v-else class="contacts-list">
      <article
        v-for="contact in props.contacts"
        :key="contact.id"
        class="contact-card"
      >
        <div class="contact-field">
          <span class="contact-label">氏名</span>
          <span class="contact-value contact-name">
            {{ displayValue(contact.name) }}
          </span>
        </div>

        <div class="contact-field">
          <span class="contact-label">役職・担当</span>
          <span class="contact-value">
            {{ displayValue(contact.role) }}
          </span>
        </div>

        <div class="contact-field">
          <span class="contact-label">携帯電話</span>
          <span class="contact-value">
            {{ displayValue(contact.mobile) }}
          </span>
        </div>
      </article>
    </div>
  </section>
</template>