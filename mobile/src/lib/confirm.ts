import { showDialog } from '@/components/ThemedDialog';

/** A plain message box in the app's own red and black style (the same on web and phones). */
export function notify(title: string, body: string) {
  showDialog({ title, body, actions: [{ label: 'OK', style: 'primary' }] });
}

/** Confirm box in the app's own style. `yes` is the red destructive action, `no` just closes. */
export function confirmAction(opts: { title: string; body: string; yes: string; no: string; onYes: () => void }) {
  showDialog({
    title: opts.title,
    body: opts.body,
    actions: [
      { label: opts.yes, style: 'danger', onPress: opts.onYes },
      { label: opts.no, style: 'ghost' },
    ],
  });
}
