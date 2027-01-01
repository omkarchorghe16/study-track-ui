import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../core/services/toast.service';
import { CopyButtonComponent } from './copy-button.component';

@Component({
  imports: [CopyButtonComponent],
  template: `<app-copy-button [source]="answer" what="the answer" />
    <div #answer>
      <p>An <b>example</b>.</p>
    </div>`,
})
class HostComponent {}

describe('CopyButtonComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function press() {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Copy the answer"]')!.click();
    await vi.waitFor(() => expect(TestBed.inject(ToastService).toasts()).toHaveLength(1));
    return TestBed.inject(ToastService).toasts()[0];
  }

  it('puts HTML and plain text on the clipboard', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { write } });
    vi.stubGlobal(
      'ClipboardItem',
      class {
        constructor(readonly parts: Record<string, Blob>) {}
      },
    );

    expect(await press()).toMatchObject({ kind: 'success', message: 'Copied.' });
    const { parts } = write.mock.calls[0][0][0] as { parts: Record<string, Blob> };
    expect(parts['text/html'].type).toBe('text/html');
    expect(parts['text/plain'].size).toBe('An example.'.length);
  });

  it('copies plain text where the browser knows no formatted copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('ClipboardItem', undefined);

    await press();
    expect(writeText).toHaveBeenCalledWith('An example.');
  });

  it('says when the browser does not allow it', async () => {
    vi.stubGlobal('navigator', {});
    expect((await press()).kind).toBe('error');
  });
});
