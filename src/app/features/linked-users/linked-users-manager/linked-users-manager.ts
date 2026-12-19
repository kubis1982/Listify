import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField } from '@angular/forms/signals';
import { I18n } from '../../../core/i18n/i18n.service';
import { TranslationKey } from '../../../core/i18n/translations/en';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { ListPermission } from '../../shopping-lists/data/shopping-list.model';
import { LinkedUser } from '../data/linked-user.model';
import { InvitationsPanel } from './invitations-panel';
import { LinkResult, LinkedUsersService, MAX_LINKED_USERS } from '../data/linked-users.service';

const ERROR_KEYS: Partial<Record<LinkResult, TranslationKey>> = {
  'not-found': 'people.notFound',
  ambiguous: 'people.ambiguous',
  self: 'people.self',
  'already-linked': 'people.alreadyLinked',
  'limit-reached': 'people.limitReached',
};

@Component({
  selector: 'app-linked-users-manager',
  imports: [FormField, InvitationsPanel],
  template: `
    <div class="page">
      <div class="page-header">
        <h1>{{ t('people.title') }}</h1>
      </div>
      <p class="intro">{{ t('people.intro') }}</p>

      <app-invitations-panel />

      <form class="link-form" novalidate (submit)="submit($event)" aria-labelledby="link-person-heading">
        <h2 id="link-person-heading">{{ t('people.addHeading') }}</h2>
        <label class="field-label" for="linked-person-query">{{ t('people.query') }}</label>
        <input
          id="linked-person-query"
          type="text"
          class="field-input"
          autocomplete="off"
          aria-describedby="linked-person-hint"
          [attr.aria-invalid]="showRequired() || !!errorKey()"
          [formField]="linkForm.query"
          (input)="result.set(null)"
        />
        <span id="linked-person-hint" class="field-info">{{ t('people.queryHint') }}</span>
        @if (showRequired()) {
          <span class="field-error">{{ t('people.queryRequired') }}</span>
        }

        <fieldset class="permission-choice">
          <legend class="field-label">{{ t('people.defaultPermission') }}</legend>
          @for (option of permissionOptions; track option.value) {
            <label class="permission-choice__option">
              <input
                type="radio"
                name="linked-person-permission"
                [value]="option.value"
                [checked]="permission() === option.value"
                (change)="permission.set(option.value)"
              />
              {{ t(option.label) }}
            </label>
          }
        </fieldset>

        <div role="alert" class="field-error link-form__message">
          @if (errorKey(); as key) {
            {{ t(key, { count: maxLinkedUsers }) }}
          }
        </div>
        <div role="status" class="field-info link-form__message">
          @if (linkedName(); as name) {
            {{ t('people.linked', { name }) }}
          }
        </div>

        <div class="form-actions">
          <button type="submit" class="btn-accent-pill-lg" [disabled]="busy()">{{ t('people.link') }}</button>
        </div>
      </form>

      <div class="section-heading">
        <h2>{{ t('people.listHeading') }}</h2>
        <span class="section-rule"></span>
      </div>
      @if (links().length === 0) {
        <p class="empty-state">{{ t('people.empty') }}</p>
      } @else {
        <ul class="list-group linked-people">
          @for (person of links(); track person.uid) {
            <li class="list-card">
              <div class="list-card__body">
                <span class="list-card__name">{{ person.name }}</span>
                <span class="pill">{{ permissionLabel(person) }}</span>
                @if (!person.accepted) {
                  <span class="pill">{{ t('people.pending') }}</span>
                }
              </div>
              <div class="list-card__actions">
                <button
                  type="button"
                  class="icon-btn"
                  (click)="remove(person)"
                  [attr.aria-label]="t('people.removeFor', { name: person.name })"
                >
                  <svg
                    class="icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18" />
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                  </svg>
                </button>
              </div>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    .intro {
      max-width: 40rem;
      margin: -2rem 0 2rem;
    }

    .link-form {
      max-width: 32rem;
      margin-bottom: 3rem;

      h2 {
        margin: 0;
        font-size: 1.125rem;
      }
    }

    .permission-choice {
      border: 0;
      margin: 0.75rem 0 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;

      legend {
        margin-bottom: 0.5rem;
      }
    }

    .permission-choice__option {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .link-form__message:empty {
      display: none;
    }

    .linked-people {
      list-style: none;
      padding: 0;
    }

    .list-card__body {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
  `,
})
export class LinkedUsersManager {
  private readonly linkedUsersService = inject(LinkedUsersService);
  private readonly confirmDialogService = inject(ConfirmDialogService);
  protected readonly t = inject(I18n).t;

  protected readonly maxLinkedUsers = MAX_LINKED_USERS;
  protected readonly permissionOptions: readonly { value: ListPermission; label: TranslationKey }[] = [
    { value: 'edit', label: 'people.permissionEdit' },
    { value: 'read', label: 'people.permissionRead' },
  ];

  protected readonly links = this.linkedUsersService.links;
  private readonly model = signal({ query: '' });
  protected readonly linkForm = form(this.model);
  private readonly query = computed(() => this.model().query);
  protected readonly permission = signal<ListPermission>('edit');
  protected readonly busy = signal(false);
  private readonly submitted = signal(false);
  /** Outcome of the last lookup; cleared on typing, since it described the old text. */
  protected readonly result = signal<LinkResult | null>(null);
  protected readonly linkedName = signal<string | null>(null);

  protected readonly showRequired = computed(() => this.submitted() && !this.query().trim());
  protected readonly errorKey = computed(() => {
    const result = this.result();
    return result ? (ERROR_KEYS[result] ?? null) : null;
  });


  protected permissionLabel(person: LinkedUser): string {
    return this.t(person.permission === 'read' ? 'people.permissionRead' : 'people.permissionEdit');
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.linkedName.set(null);
    this.result.set(null);
    const query = this.query().trim();
    if (!query || this.busy()) {
      return;
    }
    this.busy.set(true);
    const { status, person } = await this.linkedUsersService.link(query, this.permission());
    this.busy.set(false);
    this.result.set(status);
    if (person) {
      this.linkedName.set(person.name);
      this.linkForm().reset({ query: '' });
      this.submitted.set(false);
    }
  }

  protected async remove(person: LinkedUser): Promise<void> {
    const confirmed = await this.confirmDialogService.confirm({
      title: this.t('people.removeTitle'),
      message: this.t('people.removeMessage', { name: person.name }),
      confirmLabel: this.t('people.removeConfirm'),
    });
    if (confirmed) {
      await this.linkedUsersService.unlink(person.uid);
    }
  }
}
