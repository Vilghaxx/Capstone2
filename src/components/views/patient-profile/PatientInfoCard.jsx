"use client";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Calendar, ImageIcon, Mail, MapPin, Phone, StickyNote, Trash2, Upload, X } from "lucide-react";
import { formatDate } from "@/lib/format";
import { useSavePatientImage } from "@/hooks";
import { toastError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** Build a 1-2 character initials string from a full name (e.g. "Juan Dela Cruz" → "JD"). */
function getInitials(name) {
    return name
        .split(" ")
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
}

/** Read a file as a base64 data URL. */
function readFileDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error ?? new Error("Could not read file"));
        reader.readAsDataURL(file);
    });
}

function normalizeImageList(raw, legacyUrl) {
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (raw && typeof raw === "object") return Object.values(raw).filter(Boolean);
    if (legacyUrl) return [legacyUrl];
    return [];
}

const IMAGE_LIMIT = 10;

const IMAGE_SECTIONS = [
    { category: "xray", label: "X-Ray", buttonLabel: "Attach X-ray", emptyText: "No X-ray attached." },
    { category: "pre-op", label: "Pre-Op", buttonLabel: "Attach Pre-Op", emptyText: "No Pre-Op images attached." },
    { category: "post-op", label: "Post-Op", buttonLabel: "Attach Post-Op", emptyText: "No Post-Op images attached." },
];

function PatientImageGallery({ category, label, buttonLabel, emptyText, images, patientId, patientName, isDentist, saveImage, onOpenLightbox }) {
    const fileInputRef = useRef(null);

    async function handleFiles(e) {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length === 0) return;

        const slots = IMAGE_LIMIT - images.length;
        if (slots <= 0) {
            toast.error(`${label} attachments are limited to ${IMAGE_LIMIT} images.`);
            return;
        }
        let added = 0;
        for (const file of files.slice(0, slots)) {
            if (file.size > 3_000_000) {
                toast.error(`${file.name} must be under 3MB.`);
                continue;
            }
            try {
                const dataUrl = await readFileDataUrl(file);
                await saveImage.mutateAsync({
                    id: patientId,
                    data: { category, imageData: dataUrl },
                });
                added++;
            } catch (err) {
                toastError(err, `Failed to save ${file.name}`);
            }
        }
        if (added > 0) {
            toast.success(added === 1 ? `${label} image saved` : `${added} ${label} images saved`);
        }
        if (files.length > slots) {
            toast.error(`Only ${slots} more ${label} image${slots === 1 ? "" : "s"} could be added.`);
        }
    }

    async function handleRemove(index) {
        try {
            await saveImage.mutateAsync({
                id: patientId,
                data: { category, removeIndex: index },
            });
            toast.success(`${label} image removed`);
        } catch (err) {
            toastError(err, `Failed to remove ${label} image`);
        }
    }

    return (
        <div className="space-y-2 border-t border-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {label}{images.length > 0 ? ` (${images.length}/${IMAGE_LIMIT})` : ` (0/${IMAGE_LIMIT})`}
                </p>
                {isDentist && (
                    <>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleFiles}
                            className="hidden"
                        />
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={saveImage.isPending || images.length >= IMAGE_LIMIT}
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {buttonLabel}
                        </Button>
                    </>
                )}
            </div>
            {images.length > 0 ? (
                <div className="flex flex-wrap gap-3">
                    {images.map((url, index) => (
                        <div key={index} className="relative inline-block">
                            <img
                                src={url}
                                alt={`${label} ${index + 1} of ${patientName}`}
                                onClick={() => onOpenLightbox({ label, images, index })}
                                className="max-h-40 cursor-zoom-in rounded-lg border border-border object-contain transition-opacity hover:opacity-90"
                            />
                            {isDentist && (
                                <button
                                    type="button"
                                    onClick={() => handleRemove(index)}
                                    disabled={saveImage.isPending}
                                    className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                                    aria-label={`Remove ${label} ${index + 1}`}
                                >
                                    <X className="h-3 w-3" />
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            ) : (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    <span>{emptyText}</span>
                </div>
            )}
        </div>
    );
}

/**
 * Header card for the patient profile view. Shows the patient's avatar,
 * name, "patient since" date, contact details, demographics, notes, and up
 * to 10 attachments each for X-Ray, Pre-Op, and Post-Op images (dentist-only edits).
 */
export function PatientInfoCard({ patient, canManage, isDentist, onNotes, onDelete }) {
    const saveImage = useSavePatientImage();
    const [lightbox, setLightbox] = useState(null);

    const imagesByCategory = {
        xray: normalizeImageList(patient.xrays, patient.xrayUrl),
        "pre-op": normalizeImageList(patient.preOpImages, null),
        "post-op": normalizeImageList(patient.postOpImages, null),
    };

    return (
        <Card>
            <CardHeader className="flex-row items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                    <Avatar className="h-14 w-14 shrink-0">
                        <AvatarFallback className="bg-primary/10 text-base font-semibold text-primary">
                            {getInitials(patient.name) || "?"}
                        </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-xl">{patient.name}</CardTitle>
                            {patient.patientNo && (
                                <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                    #{patient.patientNo}
                                </span>
                            )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Patient since {formatDate(patient.createdAt)}
                            {patient.sex ? ` · ${patient.sex}` : ""}
                            {patient.vitals?.bloodType ? ` · Blood Type ${patient.vitals.bloodType}` : ""}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {canManage && (
                        <Button variant="outline" size="sm" onClick={onNotes}>
                            <StickyNote className="h-4 w-4" />
                            Progress Notes
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            Contact
                        </p>
                        <p className="flex items-center gap-2 text-sm">
                            <Phone className="h-4 w-4 text-muted-foreground" />
                            {patient.phone}
                        </p>
                        <p className="flex items-center gap-2 text-sm">
                            <Mail className="h-4 w-4 text-muted-foreground" />
                            <span className="truncate">{patient.email}</span>
                        </p>
                    </div>
                    <div className="space-y-1">
                        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            Demographics
                        </p>
                        <p className="flex items-center gap-2 text-sm">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            Born {formatDate(patient.dateOfBirth)}
                        </p>
                        {patient.address ? (
                            <p className="flex items-start gap-2 text-sm">
                                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                                <span>{patient.address}</span>
                            </p>
                        ) : null}
                    </div>
                    {patient.notes ? (
                        <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Progress Notes
                            </p>
                            <p className="flex items-start gap-2 text-sm">
                                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                                <span>{patient.notes}</span>
                            </p>
                        </div>
                    ) : null}
                </div>

                {/* Image Attachments: X-Ray, Pre-Op, Post-Op (limit 10 each) */}
                <div className="mt-4 space-y-4">
                    {IMAGE_SECTIONS.map((section) => (
                        <PatientImageGallery
                            key={section.category}
                            {...section}
                            images={imagesByCategory[section.category]}
                            patientId={patient.id}
                            patientName={patient.name}
                            isDentist={isDentist}
                            saveImage={saveImage}
                            onOpenLightbox={setLightbox}
                        />
                    ))}
                </div>

                {canManage && (
                    <div className="mt-4 flex justify-end border-t border-border pt-4">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={onDelete}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                            <Trash2 className="h-4 w-4" />
                            Delete Patient
                        </Button>
                    </div>
                )}
            </CardContent>
            <Dialog
                open={lightbox !== null}
                onOpenChange={(open) => {
                    if (!open) setLightbox(null);
                }}
            >
                {lightbox !== null && (
                    <DialogContent className="max-w-[90vw] sm:max-w-[700px]">
                        <DialogTitle>
                            {lightbox.label} {lightbox.index + 1} of {lightbox.images.length} — {patient.name}
                        </DialogTitle>
                        <img
                            src={lightbox.images[lightbox.index]}
                            alt={`${lightbox.label} ${lightbox.index + 1} of ${patient.name}`}
                            className="w-full rounded-lg object-contain"
                        />
                    </DialogContent>
                )}
            </Dialog>
        </Card>
    );
}
