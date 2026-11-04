"use client";

import React from "react";
import { Keyboard } from "lucide-react";

interface FrenchAccentsToolbarProps {
    onInsert: (char: string) => void;
    className?: string;
}

const ACCENT_CHARS = [
    { char: "é", label: "e accent aigu" },
    { char: "è", label: "e accent grave" },
    { char: "ê", label: "e circonflexe" },
    { char: "ë", label: "e tréma" },
    { char: "à", label: "a accent grave" },
    { char: "â", label: "a circonflexe" },
    { char: "ç", label: "c cédille" },
    { char: "ù", label: "u accent grave" },
    { char: "û", label: "u circonflexe" },
    { char: "î", label: "i circonflexe" },
    { char: "ï", label: "i tréma" },
    { char: "ô", label: "o circonflexe" },
    { char: "œ", label: "e dans l'o" },
    { char: "æ", label: "e dans l'a" },
    { char: "É", label: "E majuscule accent aigu" },
    { char: "È", label: "E majuscule accent grave" },
    { char: "À", label: "A majuscule accent grave" },
    { char: "Ç", label: "C majuscule cédille" },
];

export default function FrenchAccentsToolbar({
    onInsert,
    className = "",
}: FrenchAccentsToolbarProps) {
    return (
        <div
            className={`flex flex-wrap items-center gap-1.5 p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md select-none text-xs ${className}`}
            dir="ltr"
        >
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 mr-2 font-medium">
                <Keyboard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="hidden sm:inline text-[11px]">Accents français :</span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
                {ACCENT_CHARS.map(({ char, label }) => (
                    <button
                        key={char}
                        type="button"
                        onClick={(e) => {
                            e.preventDefault();
                            onInsert(char);
                        }}
                        title={label}
                        className="w-7 h-7 flex items-center justify-center font-serif text-sm font-semibold rounded bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/60 hover:border-blue-400 hover:text-blue-700 transition active:scale-95 shadow-2xs"
                    >
                        {char}
                    </button>
                ))}
            </div>
        </div>
    );
}

/**
 * Helper to insert text at textarea cursor position and retain focus
 */
export function insertCharIntoTextarea(
    textarea: HTMLTextAreaElement | null,
    char: string,
    setText: (updater: (prev: string) => string) => void
) {
    if (!textarea) {
        setText((prev) => prev + char);
        return;
    }

    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const before = textarea.value.substring(0, start);
    const after = textarea.value.substring(end);

    const nextVal = before + char + after;
    setText(() => nextVal);

    // Reposition cursor right after inserted character
    requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start + char.length, start + char.length);
    });
}

