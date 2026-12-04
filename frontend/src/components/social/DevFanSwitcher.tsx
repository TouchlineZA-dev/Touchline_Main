/**
 * Local testing only: a small floating "Test fan: <name> ▾" control that swaps which local test fan Fan Zone acts as.
 * Development builds only: FanZone loads it behind import.meta.env.DEV, so production builds leave it out.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { setSocialTokenProvider } from '@/services/socialApi';
import { currentDevFan, devFanToken, devFans, selectDevFan } from '@/services/socialDevFans';

const DevFanSwitcher = () => {
    const [current, setCurrent] = useState(() => currentDevFan()?.name ?? null);
    if (devFans.length === 0 || current === null) return null;

    const choose = (name: string) => {
        if (name === current) return;
        selectDevFan(name);
        setCurrent(name);
        // A new provider fires the token event: Fan Zone remounts and reloads everything as this fan.
        setSocialTokenProvider(() => devFanToken());
        toast.info(`Now testing as ${name}`);
    };

    // A portal to <body>, so the page's own stacking contexts can't cover it.
    return createPortal(
        <div className="fixed bottom-24 left-3 z-[60] md:bottom-4">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="min-h-[36px] rounded-full border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 shadow-md"
                        aria-label={`Test fan: ${current}. Change test fan`}
                    >
                        Test fan: {current} ▾
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top">
                    <DropdownMenuLabel className="text-xs">Local test fans (dev build only)</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {devFans.map((fan) => (
                        <DropdownMenuItem key={fan.name} onSelect={() => choose(fan.name)} className="text-sm">
                            {fan.name === current ? '✓ ' : ''}
                            {fan.name}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </div>,
        document.body
    );
};

export default DevFanSwitcher;
