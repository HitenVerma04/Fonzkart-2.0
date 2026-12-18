'use client';
// A password box with an eye button that shows or hides what was typed. It takes the same props as an <input> (the
// box's own classes included) and stays a password box for autofill and password managers while hidden.
import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordInput({ className, ...input }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
    const [shown, setShown] = useState(false);
    return (
        <div className="relative w-full">
            <input {...input} type={shown ? 'text' : 'password'} className={`${className ?? ''} pr-11`} />
            <button
                type="button"
                onClick={() => setShown(s => !s)}
                aria-label={shown ? 'Hide password' : 'Show password'}
                aria-pressed={shown}
                title={shown ? 'Hide password' : 'Show password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
        </div>
    );
}
