"use client";

import React, { useState } from "react";
import {
    Info,
    X,
    Clock,
    HelpCircle,
    AlertTriangle,
    Layers,
    AlertOctagon,
    Zap,
    CheckCircle2,
} from "lucide-react";
import { EXAM_SPECS } from "@/data/exam-specifications";
import { PTE_CORE_CLB_ALIGNMENT } from "@/data/pteCoreOfficialSpec";

export interface ExamGuideModalProps {
    examKey: "celpip" | "pte-core" | "tcf-canada" | "tef-canada";
    isOpen?: boolean;
    onClose?: () => void;
    trigger?: ((open: () => void) => React.ReactNode) | null;
}

export default function ExamGuideModal({
    examKey,
    isOpen: controlledIsOpen,
    onClose: controlledOnClose,
    trigger,
}: ExamGuideModalProps) {
    const [internalOpen, setInternalOpen] = useState(false);
    const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalOpen;
    const handleClose = () => {
        if (controlledOnClose) {
            controlledOnClose();
        } else {
            setInternalOpen(false);
        }
    };
    const handleOpen = () => {
        setInternalOpen(true);
    };

    const data = EXAM_SPECS[examKey];

    if (!data) return null;

    // Detect if exam has tasks with negative scoring
    const hasAnyNegativeMarking = data.sections.some((sec) =>
        sec.detailedTasks?.some((t) => t.hasNegativeMarking || t.penalty)
    );

    const getSkillBadgeStyle = (skill: string) => {
        const s = skill.toLowerCase();
        if (s.includes("speak")) {
            return "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
        }
        if (s.includes("writ")) {
            return "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800";
        }
        if (s.includes("read")) {
            return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
        }
        if (s.includes("listen")) {
            return "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800";
        }
        return "bg-slate-100 text-slate-700 border-slate-200";
    };

    const getSkillFa = (skill: string) => {
        const s = skill.toLowerCase();
        if (s.includes("speak")) return "اسپیکینگ";
        if (s.includes("writ")) return "رایتینگ";
        if (s.includes("read")) return "ریدینگ";
        if (s.includes("listen")) return "لیسنینگ";
        return skill;
    };

    const getWeightBadgeStyle = (weight: string) => {
        const w = weight.toLowerCase();
        if (w.includes("critical")) {
            return "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800 font-black";
        }
        if (w.includes("very-high")) {
            return "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800 font-bold";
        }
        if (w.includes("high")) {
            return "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800 font-semibold";
        }
        if (w.includes("medium")) {
            return "bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800 font-medium";
        }
        return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    };

    return (
        <>
            {/* دکمه باز کردن پنجره راهنما */}
            {trigger !== undefined ? (
                trigger ? trigger(handleOpen) : null
            ) : (
                <button
                    type="button"
                    onClick={handleOpen}
                    className="inline-flex items-center gap-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3.5 py-2 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 dark:text-indigo-300 dark:border-indigo-800"
                >
                    <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>راهنما و ساختار آزمون</span>
                </button>
            )}

            {/* پنجره پاپ‌آپ (Modal Backdrop & Box) */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
                    onClick={handleClose}
                >
                    <div
                        dir="rtl"
                        role="dialog"
                        aria-modal="true"
                        aria-label={data.title}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100 text-right"
                    >
                        {/* هدر مودال */}
                        <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <HelpCircle className="w-5 h-5 text-indigo-400 shrink-0" />
                                <h3 className="font-bold text-sm tracking-wide leading-tight">{data.title}</h3>
                            </div>
                            <button
                                type="button"
                                onClick={handleClose}
                                aria-label="بستن"
                                className="text-slate-400 hover:text-white p-1 rounded-md transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* بدنه محتوا با قابلیت اسکرول */}
                        <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed">
                            {/* کادرهای آمار کلیدی و منطق نمره‌دهی */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                                    <div className="text-slate-400 dark:text-slate-400 font-medium text-[11px]">مدت کل آزمون</div>
                                    <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                                        {data.totalTime || data.totalDuration}
                                    </div>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                                    <div className="text-slate-400 dark:text-slate-400 font-medium text-[11px]">تعداد بخش‌ها</div>
                                    <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                                        {data.totalSections ? `${data.totalSections} بخش مجزا` : "بخش‌های مستقل"}
                                    </div>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                                    <div className="text-slate-400 dark:text-slate-400 font-medium text-[11px]">مقیاس نمره‌دهی</div>
                                    <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                                        {data.scoring || data.scoringScale}
                                    </div>
                                </div>
                            </div>

                            {/* منطق نمره‌دهی ترکیبی (Integrated Scoring) در صورت وجود */}
                            {data.scoringLogic && (
                                <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 p-3 rounded-lg flex items-start gap-2.5 text-indigo-900 dark:text-indigo-200">
                                    <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                                    <div className="text-[11px]">
                                        <span className="font-bold">منطق نمره‌دهی ترکیبی (<bdi dir="ltr">Integrated Scoring</bdi>): </span>
                                        {data.scoringLogic}
                                    </div>
                                </div>
                            )}

                            {/* تله‌های نمره‌دهی و جدول رسمی معادل‌سازی CLB ویژه PTE Core */}
                            {examKey === "pte-core" && (
                                <div className="space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 space-y-0.5">
                                            <div className="font-extrabold text-[11px] text-amber-900 dark:text-amber-200">
                                                ⏱️ قانون سکوت ۳ ثانیه (<bdi dir="ltr">Speaking</bdi>)
                                            </div>
                                            <p className="text-[11px] text-amber-800 dark:text-amber-300">
                                                بیش از ۳ ثانیه سکوت پس از شروع ضبط، میکروفون را خودکار متوقف (<bdi dir="ltr">Completed</bdi>) می‌کند. در <bdi dir="ltr">RS</bdi> و <bdi dir="ltr">ASQ</bdi> بوق شروع وجود ندارد.
                                            </p>
                                        </div>
                                        <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 space-y-0.5">
                                            <div className="font-extrabold text-[11px] text-rose-900 dark:text-rose-200">
                                                🚫 قانون صفرشدن کل نمره و بدون <bdi dir="ltr">Essay</bdi>
                                            </div>
                                            <p className="text-[11px] text-rose-800 dark:text-rose-300">
                                                در <bdi dir="ltr">PTE Core</bdi> تسک <bdi dir="ltr">Write Essay</bdi> نداریم. در <bdi dir="ltr">Write Email</bdi> و <bdi dir="ltr">SST</bdi>، اگر <bdi dir="ltr">Content=0</bdi> یا <bdi dir="ltr">Form=0</bdi> شود کل نمره تسک صفر می‌شود.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-white dark:bg-slate-900 overflow-hidden">
                                        <div className="px-3.5 py-2 bg-indigo-50/80 dark:bg-indigo-950/50 border-b border-indigo-200/70 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-extrabold text-[11px] text-indigo-950 dark:text-indigo-200">
                                                جدول رسمی معادل‌سازی <bdi dir="ltr">PTE Core ↔ CLB</bdi> (ژانویه ۲۰۲۶)
                                            </span>
                                            <span className="text-[10px] text-indigo-700 dark:text-indigo-300">
                                                نمره کل (<bdi dir="ltr">Overall 10–90</bdi>) میانگین ساده چهار مهارت نیست
                                            </span>
                                        </div>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-[11px] text-center divide-y divide-slate-200 dark:divide-slate-800" dir="ltr">
                                                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-bold">
                                                    <tr>
                                                        <th className="py-1.5 px-2">CLB</th>
                                                        <th className="py-1.5 px-2">Listening</th>
                                                        <th className="py-1.5 px-2">Reading</th>
                                                        <th className="py-1.5 px-2">Speaking</th>
                                                        <th className="py-1.5 px-2">Writing</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                                    {PTE_CORE_CLB_ALIGNMENT.map((row) => (
                                                        <tr key={row.clb} className={row.clb >= 9 ? "bg-indigo-50/35 dark:bg-indigo-950/20 font-semibold" : ""}>
                                                            <td className="py-1.5 px-2 font-extrabold text-indigo-700 dark:text-indigo-300">CLB {row.clb}</td>
                                                            <td className="py-1.5 px-2 font-mono">{row.listening.min}–{row.listening.max}</td>
                                                            <td className="py-1.5 px-2 font-mono">{row.reading.min}–{row.reading.max}</td>
                                                            <td className="py-1.5 px-2 font-mono">{row.speaking.min}–{row.speaking.max}</td>
                                                            <td className="py-1.5 px-2 font-mono">
                                                                {row.writing.min === row.writing.max ? String(row.writing.min) : `${row.writing.min}–${row.writing.max}`}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* هشدار نمره منفی (Negative Marking Alert Box) */}
                            {hasAnyNegativeMarking && (
                                <div className="bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800 p-3.5 rounded-xl flex items-start gap-3 text-rose-950 dark:text-rose-100 shadow-xs">
                                    <AlertOctagon className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        <div className="font-bold text-xs text-rose-900 dark:text-rose-200 flex items-center gap-1.5 flex-wrap">
                                            <span>هشدار مهم: تسک‌های دارای نمره منفی (Negative Marking)</span>
                                            <span className="bg-rose-200 text-rose-800 dark:bg-rose-900 dark:text-rose-200 text-[10px] px-1.5 py-0.5 rounded-md font-bold">
                                                کسر امتیاز
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-relaxed">
                                            در تسک‌های مشخص‌شده با نشان <span className="font-bold text-rose-900 dark:text-rose-100 underline decoration-rose-400 underline-offset-2">[نمره منفی]</span> (نظیر Multiple Choice با چند پاسخ صحیح در ریدینگ و لیسنینگ و Highlight Incorrect Words)، انتخاب گزینه‌های نادرست نمره منفی کسر می‌کند. چنانچه نسبت به گزینه‌ای ۱۰۰٪ اطمینان ندارید، هرگز پاسخ تصادفی ثبت نکنید!
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* قانون ذخیره زمان */}
                            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3.5 rounded-lg flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                                <div>
                                    <span className="font-bold">قانون انتقال و ذخیره زمان: </span>
                                    {data.rolloverRule}
                                </div>
                            </div>

                            {/* لیست بخش‌ها و تسک‌ها با جدول تحلیلی */}
                            <div>
                                <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-2.5 flex items-center gap-1.5 text-xs">
                                    <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                    تفکیک گام‌به‌گام بخش‌ها و وزن‌دهی تسک‌ها
                                </h4>
                                <div className="space-y-4">
                                    {data.sections.map((sec, idx) => (
                                        <div
                                            key={idx}
                                            className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5"
                                        >
                                            <div className="flex flex-wrap justify-between items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                                                <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300">{sec.name}</span>
                                                <span className="bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                                                    {sec.tasks || sec.taskCount} • {sec.duration}
                                                </span>
                                            </div>

                                            {sec.description && (
                                                <p className="text-slate-500 dark:text-slate-400 text-[11px] leading-relaxed">
                                                    {sec.description}
                                                </p>
                                            )}

                                            {/* جدول تسک‌ها در صورت تعریف تسک‌های تفصیلی */}
                                            {sec.detailedTasks && sec.detailedTasks.length > 0 ? (
                                                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                                                    <table className="w-full text-right text-[11px] divide-y divide-slate-200 dark:divide-slate-800">
                                                        <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 font-bold">
                                                            <tr>
                                                                <th className="py-2 px-3">تسک و مشخصات</th>
                                                                <th className="py-2 px-3 whitespace-nowrap">زمان / تعداد</th>
                                                                <th className="py-2 px-3 whitespace-nowrap">تأثیر در مهارت‌ها</th>
                                                                <th className="py-2 px-3 text-center whitespace-nowrap">وزن نمره</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                                            {sec.detailedTasks.map((task, tIdx) => (
                                                                <tr
                                                                    key={tIdx}
                                                                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                                                                >
                                                                    <td className="py-2.5 px-3">
                                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                                            <span className="font-bold text-slate-900 dark:text-slate-100">
                                                                                {task.name}
                                                                            </span>
                                                                            {(task.hasNegativeMarking || task.penalty) && (
                                                                                <span className="bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800 px-1.5 py-0.2 rounded text-[10px] font-bold">
                                                                                    {task.penalty || "نمره منفی"}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <div className="text-slate-500 dark:text-slate-400 text-[10px] mt-0.5 leading-normal">
                                                                            {task.description}
                                                                        </div>
                                                                    </td>
                                                                    <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap text-[11px]">
                                                                        {task.itemCountOrTime || "—"}
                                                                    </td>
                                                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                                                        <div className="flex items-center gap-1 flex-wrap">
                                                                            {task.skills.map((skill, sIdx) => (
                                                                                <span
                                                                                    key={sIdx}
                                                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${getSkillBadgeStyle(skill)}`}
                                                                                >
                                                                                    {getSkillFa(skill)}
                                                                                </span>
                                                                            ))}
                                                                        </div>
                                                                    </td>
                                                                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                                                        <span
                                                                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] border ${getWeightBadgeStyle(task.weight)}`}
                                                                        >
                                                                            {task.weightLabelFa}{" "}
                                                                            {task.weightPercentage ? `(${task.weightPercentage})` : ""}
                                                                        </span>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                /* نمای ساده برای سایر آزمون‌ها */
                                                sec.questionTypes && (
                                                    <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                                        <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 text-[11px]">
                                                            {sec.questionTypes.map((q, qIdx) => (
                                                                <li key={qIdx}>{q}</li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                )
                                            )}

                                            {/* نکات کلیدی هر بخش */}
                                            {sec.keyTips && sec.keyTips.length > 0 && (
                                                <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-lg border border-indigo-100 dark:border-indigo-900/50">
                                                    <div className="font-semibold text-indigo-900 dark:text-indigo-300 text-[10px] mb-1 flex items-center gap-1">
                                                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                                                        <span>نکات استراتژیک این بخش:</span>
                                                    </div>
                                                    <ul className="list-disc list-inside space-y-0.5 text-slate-600 dark:text-slate-400 text-[10px]">
                                                        {sec.keyTips.map((tip, tIdx) => (
                                                            <li key={tIdx}>{tip}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* نکات و قوانین مهم کلی */}
                            <div>
                                <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5 text-xs">
                                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                                    نکات و مقررات کلیدی آزمون
                                </h4>
                                <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 text-[11px] bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
                                    {(data.keyRules ?? data.importantRules ?? []).map((rule, idx) => (
                                        <li key={idx}>{rule}</li>
                                    ))}
                                </ul>
                            </div>
                        </div>

                        {/* فوتر مودال با دکمه بستن */}
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                            <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                                منبع: راهنمای رسمی موسسه برگزارکننده
                            </span>
                            <button
                                type="button"
                                onClick={handleClose}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-1.5 rounded-lg font-medium text-xs transition cursor-pointer shadow-xs"
                            >
                                بستن پنجره
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
