"use client";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, CalendarPlus, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useMyProfile, useUpdateMyProfile } from "@/hooks";
import { useAuth } from "@/lib/auth-store";
import { toastError } from "@/lib/api";
import { useNav } from "@/lib/nav";
import { getMissingProfileRequirements } from "@/lib/clinical-constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/common/EmptyState";
import { MedicalHistoryForm } from "@/components/views/patient-profile/MedicalHistoryForm";
import { InformedConsentPanel } from "@/components/views/patient-profile/InformedConsentPanel";
const profileFormSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    phone: z.string().regex(/^(09|\+63)\d{9}$/, "Enter a valid PH mobile number (e.g. 09171234567 or +639171234567)"),
    email: z.string().email("Invalid email address"),
    dateOfBirth: z.string().min(1, "Date of birth is required"),
    address: z.string().min(2, "Home address is required"),
    allergies: z.string().max(100, "Must be under 100 characters").optional().default(""),
    specialCondition: z.string().max(100, "Must be under 100 characters").optional().default(""),
});
const VALID_TABS = new Set(["basic", "history", "consent"]);
export default function PatientProfileEditView() {
    const navigate = useNav((s) => s.navigate);
    const params = useNav((s) => s.params);
    const updateUser = useAuth((s) => s.updateUser);
    const { data, isLoading, isError } = useMyProfile();
    const updateProfile = useUpdateMyProfile();
    const patient = data === null || data === void 0 ? void 0 : data.patient;
    const requestedTab = VALID_TABS.has(params?.tab) ? params.tab : "basic";
    const [activeTab, setActiveTab] = useState(requestedTab);
    const [prevRequestedTab, setPrevRequestedTab] = useState(requestedTab);
    if (requestedTab !== prevRequestedTab) {
        setPrevRequestedTab(requestedTab);
        setActiveTab(requestedTab);
    }
    const form = useForm({
        resolver: zodResolver(profileFormSchema),
        defaultValues: {
            name: "",
            phone: "",
            email: "",
            dateOfBirth: "",
            address: "",
            allergies: "",
            specialCondition: "",
        },
    });
    useEffect(() => {
        var _a, _b, _c;
        if (patient) {
            form.reset({
                name: patient.name,
                phone: patient.phone,
                email: patient.email,
                dateOfBirth: patient.dateOfBirth,
                address: (_a = patient.address) !== null && _a !== void 0 ? _a : "",
                allergies: (_b = patient.allergies) !== null && _b !== void 0 ? _b : "",
                specialCondition: (_c = patient.specialCondition) !== null && _c !== void 0 ? _c : "",
            });
        }
    }, [patient, form]);
    async function onSubmit(values) {
        try {
            const updated = await updateProfile.mutateAsync(values);
            updateUser({ name: values.name });
            const remaining = getMissingProfileRequirements(updated);
            if (remaining.length > 0 && remaining[0].tab !== "basic") {
                toast.success("Basic info saved — please complete the remaining section(s) to book.");
                setActiveTab(remaining[0].tab);
            }
            else {
                toast.success("Profile updated");
            }
        }
        catch (err) {
            toastError(err, "Failed to update profile");
        }
    }
    if (isLoading) {
        return (<div className="mx-auto max-w-2xl space-y-6">
        <Skeleton className="h-9 w-40"/>
        <Skeleton className="h-80 w-full rounded-xl"/>
      </div>);
    }
    if (isError || !patient) {
        return (<EmptyState title="Could not load profile" message="Please try again later." action={<Button onClick={() => navigate("dashboard")}>
            <ArrowLeft className="h-4 w-4"/>
            Back to Dashboard
          </Button>}/>);
    }
    const missing = getMissingProfileRequirements(patient);
    const basicMissing = missing.some((m) => m.tab === "basic");
    const historyMissing = missing.some((m) => m.tab === "history");
    const consentMissing = missing.some((m) => m.tab === "consent");
    const readyToBook = missing.length === 0;
    return (<div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate("dashboard")} className="-ml-2 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4"/>
          Back to Dashboard
        </Button>
        {readyToBook && (<Button size="sm" onClick={() => navigate("book")}>
            <CalendarPlus className="h-4 w-4"/>
            Book Appointment
          </Button>)}
      </div>

      {readyToBook ? (<div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800 dark:border-green-900/40 dark:bg-green-950/30 dark:text-green-200">
          <CheckCircle2 className="h-4 w-4 shrink-0"/>
          <span>Your profile and intake are complete — you are ready to book an appointment.</span>
        </div>) : (<div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200">
          <span className="font-semibold">Required before booking:</span>{" "}
          {missing.map((m) => m.label).join(" · ")}
        </div>)}

      <Card>
        <CardHeader>
          <CardTitle>My Profile &amp; Dental Intake</CardTitle>
          <CardDescription>
            Complete all three tabs so you can schedule appointments with the clinic.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="flex w-full overflow-x-auto sm:w-auto">
              <TabsTrigger value="basic" className="gap-1.5">
                Basic Info
                {basicMissing ? <Badge variant="outline" className="h-4 px-1 text-[10px] text-amber-700">Required</Badge> : <CheckCircle2 className="h-3.5 w-3.5 text-green-600"/>}
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5">
                Dental &amp; Medical History
                {historyMissing ? <Badge variant="outline" className="h-4 px-1 text-[10px] text-amber-700">Required</Badge> : <CheckCircle2 className="h-3.5 w-3.5 text-green-600"/>}
              </TabsTrigger>
              <TabsTrigger value="consent" className="gap-1.5">
                Informed Consent
                {consentMissing ? <Badge variant="outline" className="h-4 px-1 text-[10px] text-amber-700">Required</Badge> : <CheckCircle2 className="h-3.5 w-3.5 text-green-600"/>}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="mt-4">
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField control={form.control} name="name" render={({ field }) => (<FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Juan Dela Cruz" {...field}/>
                        </FormControl>
                        <FormMessage />
                      </FormItem>)}/>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="phone" render={({ field }) => (<FormItem>
                          <FormLabel>Phone</FormLabel>
                          <FormControl>
                            <Input placeholder="+639171234567" {...field}/>
                          </FormControl>
                          <FormMessage />
                        </FormItem>)}/>
                    <FormField control={form.control} name="email" render={({ field }) => (<FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="juan@example.com" {...field} readOnly className="opacity-60 cursor-not-allowed"/>
                          </FormControl>
                          <FormMessage />
                        </FormItem>)}/>
                  </div>
                  <FormField control={form.control} name="dateOfBirth" render={({ field }) => (<FormItem>
                        <FormLabel>Date of Birth</FormLabel>
                        <FormControl>
                          <Input type="date" {...field}/>
                        </FormControl>
                        <FormMessage />
                      </FormItem>)}/>
                  <FormField control={form.control} name="address" render={({ field }) => (<FormItem>
                        <FormLabel>Home Address</FormLabel>
                        <FormControl>
                          <Input placeholder="123 Main St, Quezon City" {...field}/>
                        </FormControl>
                        <FormMessage />
                      </FormItem>)}/>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="allergies" render={({ field }) => (<FormItem>
                          <FormLabel>Allergies (optional)</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Penicillin, Latex" {...field}/>
                          </FormControl>
                          <FormMessage />
                        </FormItem>)}/>
                    <FormField control={form.control} name="specialCondition" render={({ field }) => (<FormItem>
                          <FormLabel>Special Condition (optional)</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. PWD, Asthma, Diabetes" {...field}/>
                          </FormControl>
                          <FormMessage />
                        </FormItem>)}/>
                  </div>
                  <div className="flex gap-3 pt-2">
                    <Button type="button" variant="outline" onClick={() => navigate("dashboard")} disabled={updateProfile.isPending}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={updateProfile.isPending}>
                      {updateProfile.isPending ? "Saving…" : "Save Changes"}
                    </Button>
                  </div>
                </form>
              </Form>
            </TabsContent>

            <TabsContent value="history" className="mt-4">
              <MedicalHistoryForm patient={patient} canEdit/>
            </TabsContent>

            <TabsContent value="consent" className="mt-4">
              <InformedConsentPanel patient={patient} canSign/>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>);
}
