import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { matchesWords } from '../../shared/util/matches-words';

export interface RoleOption {
  id: number;
  label: string;
  /** Shown, but it cannot be picked yet. */
  disabled?: boolean;
}

export interface RoleGroup {
  label: string;
  options: RoleOption[];
}

/** The catalog's role dropdown: open it to see every role, or type to narrow the list. Arrow keys and Enter pick, Escape closes. */
@Component({
  selector: 'app-role-select',
  template: `
    <div class="field">
      <label for="role-box" class="field-label">Role</label>
      <div class="box">
        <input
          #box
          id="role-box"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-controls="role-options"
          autocomplete="off"
          [attr.aria-expanded]="open()"
          [attr.aria-activedescendant]="open() && activeId() !== null ? 'role-option-' + activeId() : null"
          [placeholder]="selectedLabel() || 'Type to find a role'"
          [value]="open() ? query() : selectedLabel()"
          (focus)="box.select()"
          (click)="show()"
          (input)="type(box.value)"
          (keydown)="onKey($event)"
          (blur)="open.set(false)"
        />
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        @if (open()) {
          <div class="card list">
            @if (shown().length) {
              <div id="role-options" role="listbox" aria-label="Roles">
                @for (group of shown(); track group.label) {
                  <div role="group" [attr.aria-label]="group.label">
                    <div class="group-name" aria-hidden="true">{{ group.label }}</div>
                    @for (option of group.options; track option.id) {
                      <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- arrow keys and Enter in the box move through the options -->
                      <div
                        class="option"
                        role="option"
                        [id]="'role-option-' + option.id"
                        [class.active]="option.id === activeId()"
                        [attr.aria-selected]="option.id === selectedId()"
                        [attr.aria-disabled]="option.disabled ? true : null"
                        (mousedown)="$event.preventDefault()"
                        (click)="pick(option)"
                      >
                        {{ option.label }}
                      </div>
                    }
                  </div>
                }
              </div>
            } @else {
              <p class="text-muted none" role="status">No role matches.</p>
            }
          </div>
        }
      </div>
    </div>
  `,
  styleUrl: './role-select.component.scss',
})
export class RoleSelectComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly groups = input.required<RoleGroup[]>();
  readonly selectedId = input<number | null>(null);
  readonly picked = output<number>();

  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly activeId = signal<number | null>(null);
  protected readonly selectedLabel = computed(
    () =>
      this.groups()
        .flatMap((group) => group.options)
        .find((option) => option.id === this.selectedId())?.label ?? '',
  );
  /** The roles with every word typed; a group with none is left out. */
  protected readonly shown = computed(() =>
    this.groups()
      .map((group) => ({ ...group, options: group.options.filter((option) => matchesWords(option.label, this.query())) }))
      .filter((group) => group.options.length),
  );
  private readonly pickable = computed(() =>
    this.shown()
      .flatMap((group) => group.options)
      .filter((option) => !option.disabled),
  );

  protected show(): void {
    if (!this.open()) {
      this.query.set('');
      this.open.set(true);
      this.activate(this.selectedId());
    }
  }

  protected type(words: string): void {
    this.query.set(words);
    this.open.set(true);
    this.activate(this.pickable()[0]?.id ?? null);
  }

  protected pick(option: RoleOption): void {
    if (option.disabled) {
      return;
    }
    this.open.set(false);
    if (option.id !== this.selectedId()) {
      this.picked.emit(option.id);
    }
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (this.open()) {
        this.move(event.key === 'ArrowDown' ? 1 : -1);
      } else {
        this.show();
      }
    } else if (event.key === 'Enter' && this.open()) {
      event.preventDefault();
      const option = this.pickable().find((each) => each.id === this.activeId());
      if (option) {
        this.pick(option);
      }
    } else if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.open.set(false);
    }
  }

  private move(step: number): void {
    const options = this.pickable();
    if (options.length) {
      const at = options.findIndex((option) => option.id === this.activeId());
      const next = at < 0 ? (step > 0 ? 0 : options.length - 1) : (at + step + options.length) % options.length;
      this.activate(options[next].id);
    }
  }

  private activate(id: number | null): void {
    this.activeId.set(id);
    // After the list is drawn.
    requestAnimationFrame(() => this.host.nativeElement.querySelector('.option.active')?.scrollIntoView?.({ block: 'nearest' }));
  }
}
