"use client";
import { useState } from "react";
import { toast } from "sonner";
import { useUpdatePatientNotes } from "@/hooks";
import { toastError } from "@/lib/api";
import { CharCount } from "@/components/common/CharCount";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, } from "@/components/ui/dialog";
/**
 * Minimal dialog for editing a patient's clinical notes (allergies,
 * medical conditions, etc.). Only the notes field — contact info and
 * demographics are intentionally read-only in the profile view.
 */
export function NotesDialog({ patient, open, onOpenChange, }) {
    var _a;
    const updateNotes = useUpdatePatientNotes();
    const [notes, setNotes] = useState((_a = patient.notes) !== null && _a !== void 0 ? _a : "");
    const [wasOpen, setWasOpen] = useState(false);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            setNotes(patient.notes ?? "");
        }
    }
    async function handleSave() {
        try {
            await updateNotes.mutateAsync({
                id: patient.id,
                notes,
            });
            toast.success("Notes updated");
            onOpenChange(false);
        }
        catch (err) {
            toastError(err, "Failed to update notes");
        }
    }
    return (<Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Patient Progress Notes</DialogTitle>
          <DialogDescription>
            Allergies, medical conditions, and other clinical notes for{" "}
            {patient.name}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Label htmlFor="notes">Progress Notes</Label>
          <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Allergies, medical conditions, etc." className="min-h-[150px]"/>
          <CharCount current={notes.length}/>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={updateNotes.isPending}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={updateNotes.isPending}>
            {updateNotes.isPending ? "Saving…" : "Save Progress Notes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>);
}
