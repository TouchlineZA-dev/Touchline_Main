import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { REPORT_REASONS, socialApi } from '@/services/socialApi';
import type { ReportTarget, SocialApiError } from '@/services/socialApi';
import { InlineRefusal } from './common';
import { useSocialFeedback } from './feedback';

/** Report a thread, post, message or room. Stays available while the fan is muted. */
export const ReportDialog = ({
    target,
    onClose
}: {
    target: { type: ReportTarget; id: number } | null;
    onClose: () => void;
}) => {
    const { run } = useSocialFeedback();
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');
    const [inline, setInline] = useState<SocialApiError | null>(null);
    const [sending, setSending] = useState(false);

    const close = () => {
        setReason('');
        setNote('');
        setInline(null);
        onClose();
    };

    const submit = async () => {
        if (!target || !reason) return;
        setSending(true);
        setInline(null);
        const receipt = await run(() => socialApi.report(target.type, target.id, reason, note.trim() || undefined), { onInline: setInline });
        setSending(false);
        if (receipt) {
            toast.success('Thanks. A moderator will take a look.');
            close();
        }
    };

    return (
        <Dialog open={target !== null} onOpenChange={(open) => !open && close()}>
            <DialogContent className="w-[min(92vw,26rem)]">
                <DialogHeader>
                    <DialogTitle className="text-left">Report</DialogTitle>
                    <DialogDescription className="text-left">Who reported is kept private. Moderators see the reason and your note.</DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap gap-2">
                    {REPORT_REASONS.map((r) => (
                        <button
                            key={r.value}
                            type="button"
                            onClick={() => setReason(r.value)}
                            className={cn(
                                'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                                reason === r.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border/70 text-muted-foreground hover:text-foreground'
                            )}
                        >
                            {r.label}
                        </button>
                    ))}
                </div>
                <div>
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Add a note (optional)" rows={3} />
                    <InlineRefusal error={inline} />
                </div>
                <Button onClick={submit} disabled={!reason || sending}>
                    {sending ? 'Sending…' : 'Send report'}
                </Button>
            </DialogContent>
        </Dialog>
    );
};
