import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Badge } from "./ui/badge";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "./ui/sidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import {
  LogOut,
  User,
  Plus,
  FileText,
  Settings,
  Search,
  CheckCircle,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "./ui/api";

export type HRDashboardProps = {
  user: any;
  onLogout: () => void;
  onUserUpdate: (user: any) => void;
  jobs: any[];
  setJobs: (jobs: any[]) => void;
  referrals: any[];
  setReferrals: (referrals: any[]) => void;
  users: any[];
  setUsers: (users: any[]) => void;
  referralLimits: { [key: string]: number };
  setReferralLimits: (limits: { [key: string]: number }) => void;
  refreshJobs: () => void;
  refreshReferrals: () => void;
  refreshUsers: () => void;
  refreshReferralLimits: () => void;
};

export function HRDashboard({ user, onLogout, onUserUpdate, jobs, setJobs, referrals, setReferrals, users, setUsers, referralLimits, setReferralLimits, refreshJobs, refreshReferrals, refreshUsers, refreshReferralLimits }: HRDashboardProps) {
  const [activeView, setActiveView] = useState("profile");
  // Show password dialog only on initial login, never on refresh, persist across tabs
  const passwordDialogKey = `passwordDialogShown_${user.id}`;
  const [isPasswordDialogOpen, setIsPasswordDialogOpen] = useState(() => {
    if (user.firstLogin && !localStorage.getItem(passwordDialogKey)) {
      localStorage.setItem(passwordDialogKey, 'true');
      return true;
    }
    return false;
  });
  // Reset dialog shown flag on logout
  const handleLogoutWrapper = () => {
    localStorage.removeItem(passwordDialogKey);
    onLogout();
  };
  const [passwordForm, setPasswordForm] = useState({ current: "", new: "", confirm: "" });
  const [jobForm, setJobForm] = useState({ title: "", description: "", referralBonus: "" });
  const [selectedReferral, setSelectedReferral] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [limitForm, setLimitForm] = useState({ employeeId: "", limit: "" });
  const [interviewDateTime, setInterviewDateTime] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Only fetch if user is present and authenticated
    if (user && user.id) {
      fetchAll();
    }
  }, [user]);

  // Prevent rendering dashboard if user is not authenticated
  if (!user || !user.id) {
    return null;
  }

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [usersRes, referralsRes] = await Promise.all([
        api.getUsers(),
        api.getReferrals(),
      ]);
      setUsers(usersRes);
      setReferrals(referralsRes);
      setReferralLimits(await api.getReferralLimits());
    } catch {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  const employees = users.filter((u: any) => u.role === "Employee");
  const filteredReferrals = searchTerm
    ? referrals.filter((r: any) => {
        const employee = employees.find((e: any) => e.id === r.employeeId);
        return employee?.name.toLowerCase().includes(searchTerm.toLowerCase());
      })
    : referrals;

  const getStatusColor = (status: string) => {
    switch (status) {
      case "verified":
        return "bg-blue-100 text-blue-800";
      case "interviewed":
        return "bg-yellow-100 text-yellow-800";
      case "confirmed":
        return "bg-green-100 text-green-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const canProgressTo = (currentStatus: string, targetStatus: string) => {
    // Match backend status values exactly
    const statusOrder = ["Pending", "Verified", "Interview Scheduled", "Confirmed", "Rejected"];
    const currentIndex = statusOrder.indexOf((currentStatus || "Pending"));
    const targetMap: Record<string, string> = {
      verified: "Verified",
      interviewed: "Interview Scheduled",
      confirmed: "Confirmed"
    };
    const key = targetStatus.toLowerCase();
    const mappedTarget = targetMap[key] || targetStatus;
    const targetIndex = statusOrder.indexOf(mappedTarget);
    return targetIndex === currentIndex + 1;
  };

  const handleJobSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Validation rules:
    // - title: required, max 50 chars
    // - description: optional, max 500 chars
    // - referralBonus: required number, 0 <= bonus < 5_000_000
    if (!jobForm.title || jobForm.title.trim().length === 0) {
      toast.error('Job title is required');
      return;
    }
    if (jobForm.title.length > 50) {
      toast.error('Job title must be at most 50 characters');
      return;
    }
    if (jobForm.description && jobForm.description.length > 500) {
      toast.error('Job description must be at most 500 characters');
      return;
    }
    const bonus = parseInt(jobForm.referralBonus || '0');
    if (isNaN(bonus) || bonus < 0) {
      toast.error('Referral bonus must be a non-negative number');
      return;
    }
    if (bonus >= 5000000) {
      toast.error('Referral bonus must be less than 5,000,000');
      return;
    }

    try {
      setLoading(true);
      const payload = {
        title: jobForm.title.trim(),
        description: jobForm.description,
        referralBonus: bonus,
        CreatedBy: user?.id ?? 4 // fallback to demo HR user if user.id is missing
      };
      await api.createJob(payload);
      setJobForm({ title: "", description: "", referralBonus: "" });
      toast.success("Job posted successfully!");
      await refreshJobs();
    } catch {
      toast.error("Failed to post job");
    } finally {
      setLoading(false);
    }
  };

  // compute interviews scheduled for today
  const today = new Date();
  const isSameDay = (dateStr?: string) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
  };
  const interviewsToday = (referrals || []).filter((r: any) => {
    const status = (r.status || '').toString().toLowerCase();
    return status === 'interview scheduled' && r.interviewDateTime && isSameDay(r.interviewDateTime);
  }).length;

  const handleSetLimit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const employee = employees.find((e: any) => e.id === parseInt(limitForm.employeeId));
    const currentUsed = referrals.filter(
      (r: any) => r.employeeId === parseInt(limitForm.employeeId)
    ).length;
    const newLimit = parseInt(limitForm.limit);
    if (isNaN(newLimit) || newLimit < 0) {
      toast.error('Limit must be a non-negative integer');
      return;
    }
    if (newLimit > 20) {
      toast.error('Limit cannot exceed 20');
      return;
    }
    if (newLimit < currentUsed) {
      toast.error(
        `Cannot set limit below ${currentUsed}. Employee has already made ${currentUsed} referrals.`
      );
      return;
    }
    try {
      setLoading(true);
      await api.setReferralLimit(limitForm.employeeId, newLimit);
      setLimitForm({ employeeId: "", limit: "" });
      toast.success(`Referral limit set to ${newLimit} for ${employee.name}`);
      // Always refresh limits after setting
      await refreshReferralLimits();
    } catch {
      toast.error("Failed to set referral limit");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (referralId: number, newStatus: string) => {
    try {
      setLoading(true);
      let interviewDT = undefined;
      // If the new status involves scheduling an interview, send the chosen datetime.
      if (newStatus && newStatus.toString().toLowerCase().includes("interview") && interviewDateTime) {
        interviewDT = interviewDateTime;
      }
      const res = await api.updateReferralStatus(referralId, newStatus, interviewDT);
      if (res && typeof res.emailsSent !== 'undefined' && res.emailsSent > 0) {
        if (res.scheduledAt) {
          const scheduled = new Date(res.scheduledAt).toLocaleString();
          toast.success(`Status updated to ${newStatus}. All email(s) sent. Interview scheduled for ${scheduled}.`);
        } else {
          toast.success(`Status updated to ${newStatus}. All email(s) sent.`);
        }
      } else {
        toast.success(`Status updated to ${newStatus}`);
      }
      setSelectedReferral(null);
      setInterviewDateTime("");
      fetchAll();
    } catch {
      toast.error("Failed to update status");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (passwordForm.new !== passwordForm.confirm) {
      toast.error("Passwords do not match");
      return;
    }
    if (passwordForm.new.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    try {
      setLoading(true);
      await api.changeHRPassword(
        user.id,
        passwordForm.current,
        passwordForm.new,
        passwordForm.confirm
      );
      const updatedUser = { ...user, password: passwordForm.new, firstLogin: false };
      onUserUpdate(updatedUser);
      toast.success("Password updated successfully!");
      setPasswordForm({ current: "", new: "", confirm: "" });
      setIsPasswordDialogOpen(false);
    } catch (err) {
      toast.error("Failed to update password: " + ((err as any)?.message || ""));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SidebarProvider>
      <div className="app-container">
        {/* Sidebar */}
        <Sidebar className="accent-bg">
          <SidebarHeader className="p-4">
            <h2>HR Portal</h2>
            <p className="text-xl md:text-2xl font-semibold text-muted-foreground">{user.name}</p>
          </SidebarHeader>
          <SidebarContent>
            <SidebarMenu>
              {[
                { id: "profile", label: "Profile", icon: User },
                { id: "jobs", label: "Add Job", icon: Plus },
                { id: "referrals", label: "Referral Forms", icon: FileText },
                { id: "limits", label: "Set Limits", icon: Settings },
              ].map((item) => (
                <SidebarMenuItem key={item.id}>
                  <SidebarMenuButton
                    onClick={() => setActiveView(item.id)}
                    isActive={activeView === item.id}
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarContent>
          <SidebarFooter className="p-4">
            <Button variant="outline" onClick={handleLogoutWrapper} className="w-full">
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </SidebarFooter>
        </Sidebar>

        {/* Main */}
        <main className="dashboard-main">
          <header className="p-4 rounded-lg muted-text">
            <div className="flex items-center gap-4">
              <SidebarTrigger />
              <div className="page-title-badge">
                <div className="page-title-icon"><FileText className="h-5 w-5" /></div>
                <div className="page-title-text">
                  <div className="page-title-main">HR Dashboard</div>
                  <div className="page-title-sub">People & Referrals Overview</div>
                </div>
                <div
                  className={`page-title-chip ${interviewsToday > 0 ? 'pulse' : 'muted'}`}
                  title={interviewsToday > 0 ? `${interviewsToday} interview${interviewsToday === 1 ? '' : 's'} today` : 'No interviews scheduled for today'}
                >
                  {interviewsToday > 0 ? (
                    <>
                      <div className="chip-count">{interviewsToday}</div>
                      <div className="chip-label">{interviewsToday === 1 ? 'interview today' : 'interviews today'}</div>
                    </>
                  ) : (
                    <div className="chip-label">No interviews today</div>
                  )}
                </div>
              </div>
              <div className="ml-auto flex items-center gap-4">
                <div className="greeting-badge">
                  <div className="greeting-avatar">{(user.name || '').split(' ').map((n:string)=>n[0]).slice(0,2).join('').toUpperCase()}</div>
                  <div className="greeting-text">
                    <div className="greeting-line">Welcome, <span className="greeting-name">{user.name}</span></div>
                    <div className="greeting-sub">Have a productive day!</div>
                  </div>
                </div>
              </div>
            </div>
          </header>

          <div className="dashboard-grid cards-scroll">
            {/* Metrics Row */}
            <div className="metric-widget">
              <div className="metric-value">{referrals.length}</div>
              <div className="metric-label">Total Referrals</div>
            </div>
            <div className="metric-widget">
              <div className="metric-value">{referrals.filter((r:any)=>r.status === 'Interview Scheduled').length}</div>
              <div className="metric-label">Interviews Scheduled</div>
            </div>
            <div className="metric-widget">
              <div className="metric-value">{referrals.filter((r:any)=>r.status === 'Confirmed').length}</div>
              <div className="metric-label">Confirmed Hires</div>
            </div>
            <div className="metric-widget inspire col-span-3">
              Hire the best. Celebrate the wins. Inspire someone today.
            </div>
            {/* Profile */}
            {activeView === "profile" && (
              <Card className="profile-card col-span-3">
                <CardHeader>
                  <CardTitle>Profile Information</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><Label>Name</Label><p>{user.name}</p></div>
                    <div><Label>Role</Label><p>{user.role}</p></div>
                    <div><Label>Project</Label><p>{user.project}</p></div>
                    <div><Label>Place of Work</Label><p>{user.workplace}</p></div>
                    <div><Label>Designation</Label><p>{user.designation}</p></div>
                    <div><Label>Email</Label><p className="break-words">{user.email}</p></div>
                  </div>
                  <Button onClick={() => setActiveView("password")}>Change Password</Button>
                </CardContent>
              </Card>
            )}

            {/* Jobs */}
            {activeView === "jobs" && (
              <div className="space-y-4">
                <Card className="card-fill">
                  <CardHeader>
                    <CardTitle>Add New Job</CardTitle>
                    <CardDescription>Post a new job opening for employee referrals</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleJobSubmit} className="space-y-4">
                      <div>
                        <Label htmlFor="jobTitle">Job Title</Label>
                        <Input
                          id="jobTitle"
                          value={jobForm.title}
                          onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                          required
                        />
                      </div>
                      <div>
                        <Label htmlFor="jobDescription">Job Description</Label>
                        <Textarea
                          id="jobDescription"
                          value={jobForm.description}
                          onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                          rows={4}
                          required
                        />
                      </div>
                      <div>
                        <Label htmlFor="referralBonus">Referral Bonus Amount (₹)</Label>
                        <Input
                          id="referralBonus"
                          type="number"
                          value={jobForm.referralBonus}
                          onChange={(e) => setJobForm({ ...jobForm, referralBonus: e.target.value })}
                          required
                        />
                      </div>
                      <Button type="submit">Post Job</Button>
                    </form>
                  </CardContent>
                </Card>
                <Card className="card-fill">
                  <CardHeader>
                    <CardTitle>All Jobs</CardTitle>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <div className="space-y-2">
                      {jobs.length === 0 && <p className="muted-text">No jobs posted yet.</p>}
                      <div className="space-y-2">
                        {jobs.map((job) => (
                          <div key={job.id} className="flex items-center justify-between p-2 rounded bg-white/5 gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold truncate">{job.title}</div>
                              <div className="text-sm muted-text truncate">{job.description}</div>
                            </div>
                            <div className="text-sm muted-text mr-4">Bonus: ₹{job.referralBonus}</div>
                            <div>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={async () => {
                                  if (window.confirm('Are you sure you want to delete this job?')) {
                                    try {
                                      await api.deleteJob(job.id);
                                      toast.success('Job deleted successfully');
                                      refreshJobs();
                                    } catch {
                                      toast.error('Failed to delete job');
                                    }
                                  }
                                }}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Referrals */}
            {activeView === "referrals" && (
              <Card key="referrals" className="col-span-2 card-fill">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Referrals</CardTitle>
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search by employee name..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          className="pl-10 w-96"
                        />
                      </div>
                    </div>
                  </div>
                  <CardDescription className="muted-text">Manage referrals and schedule interviews</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 overflow-auto">
                  <div className="grid gap-3">
                    {filteredReferrals.length === 0 && (
                      <div className="text-center py-8 muted-text">{searchTerm ? "No referrals found matching your search." : "No referrals received yet."}</div>
                    )}
                    {filteredReferrals.map((referral: any) => {
                      const employee = users.find((e: any) => e.id === referral.employeeId);
                      const job = jobs.find((j: any) => j.id === referral.jobId);

                      // --- Fix: Detect resume presence using actual DB fields and correct casing ---
                      const hasResume =
                        !!referral.resumePdf ||
                        !!referral.ResumePdf ||
                        !!referral.resumeBlob ||
                        !!referral.ResumeBlob;

                      // Prefer backend DownloadResumeUrl, else fallback to download endpoint
                      const downloadUrl =
                        referral.DownloadResumeUrl ||
                        `/api/hr/download-resume/${referral.id}`;

                      return (
                        <div key={referral.id} className="p-4 rounded-lg bg-white/6 flex items-center justify-between">
                          <div>
                            <div className="text-lg font-semibold">{referral.candidateName}</div>
                            <div className="text-sm muted-text">Referred by {employee?.name} • {job?.title}</div>
                            <div className="mt-2 text-sm">
                              <span className="mr-4"><strong>Company:</strong> {referral.currentCompany}</span>
                              <span className="mr-4"><strong>Email:</strong> {referral.candidateEmail}</span>
                              {referral.interviewDateTime && (
                                <span className="mr-4"><strong>Interview:</strong> {new Date(referral.interviewDateTime).toLocaleString()}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Badge className={getStatusColor(referral.status)}>{referral.status || "Pending"}</Badge>
                            <Button size="sm" onClick={() => setSelectedReferral(referral)} disabled={referral.status === "confirmed"}>Manage Status</Button>
                            {/* --- Always show Download PDF button if resume filename/path/blob exists --- */}
                            {hasResume ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={async () => {
                                  try {
                                    // Use fetch to download and trigger browser download without navigation
                                    const res = await fetch(downloadUrl, {
                                      credentials: "include"
                                    });
                                    if (!res.ok) {
                                      toast.error("Failed to download resume");
                                      return;
                                    }
                                    // Always treat the blob as PDF
                                    let filename = "resume.pdf";
                                    const disposition = res.headers.get("content-disposition");
                                    if (disposition && disposition.includes("filename=")) {
                                      filename = disposition.split("filename=")[1].split(";")[0].replace(/(^"|"$)/g, "");
                                    } else if (referral.resumePdf || referral.ResumePdf) {
                                      filename = referral.resumePdf || referral.ResumePdf;
                                    }
                                    filename = filename.split(/[\\/]/).pop() || "resume.pdf";
                                    const blob = await res.blob();
                                    // Ensure the blob is a PDF by setting the MIME type
                                    const pdfBlob = new Blob([blob], { type: "application/pdf" });
                                    const url = window.URL.createObjectURL(pdfBlob);
                                    const a = document.createElement("a");
                                    a.href = url;
                                    a.download = filename;
                                    a.target = "_blank";
                                    document.body.appendChild(a);
                                    a.click();
                                    setTimeout(() => {
                                      window.URL.revokeObjectURL(url);
                                      a.remove();
                                    }, 100);
                                  } catch (err) {
                                    toast.error("Download failed");
                                  }
                                }}
                              >
                                Download PDF
                              </Button>
                            ) : (
                              <span style={{ marginLeft: 8, color: "#888", fontSize: 13 }}>No resume</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Referral Status Dialog */}
            {selectedReferral && (
              <Dialog open={!!selectedReferral} onOpenChange={() => setSelectedReferral(null)}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Manage Referral Status</DialogTitle>
                    <DialogDescription>
                      Update the status for {selectedReferral.candidateName}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span>Current Status:</span>
                      <Badge className={getStatusColor(selectedReferral.status)}>
                        {selectedReferral.status || "Pending"}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      {canProgressTo(selectedReferral.status, "verified") && (
                        <Button
                          onClick={() => handleStatusUpdate(selectedReferral.id, "Verified")}
                          className="w-full"
                        >
                          <CheckCircle className="h-4 w-4 mr-2" />
                          Mark as Verified
                        </Button>
                      )}
                      {canProgressTo(selectedReferral.status, "interviewed") && (
                        <div className="space-y-2">
                          <Label htmlFor="interviewDateTime">Interview Date & Time</Label>
                          <Input
                            id="interviewDateTime"
                            type="datetime-local"
                            value={interviewDateTime}
                            onChange={(e) => setInterviewDateTime(e.target.value)}
                            required
                          />
                          <Button
                            onClick={() => handleStatusUpdate(selectedReferral.id, "Interview Scheduled")}
                            className="w-full"
                            disabled={!interviewDateTime}
                          >
                            <Calendar className="h-4 w-4 mr-2" />
                            Schedule Interview
                          </Button>
                        </div>
                      )}
                      {canProgressTo(selectedReferral.status, "confirmed") && (
                        <Button
                          onClick={() => handleStatusUpdate(selectedReferral.id, "Confirmed")}
                          className="w-full"
                        >
                          <CheckCircle className="h-4 w-4 mr-2" />
                          Confirm Candidate
                        </Button>
                      )}
                      {selectedReferral.status !== "Confirmed" && (
                        <Button
                          variant="destructive"
                          onClick={() => handleStatusUpdate(selectedReferral.id, "Rejected")}
                          className="w-full"
                        >
                          Cancel Application
                        </Button>
                      )}
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {/* Limits */}
            {activeView === "limits" && (
              <Card className="card-fill">
                <CardHeader>
                  <CardTitle>Set Employee Referral Limits</CardTitle>
                  <CardDescription className="muted-text">Manage how many referrals each employee can make</CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  <form onSubmit={handleSetLimit} className="space-y-4">
                    <div>
                      <Label htmlFor="employee">Employee</Label>
                      <select
                        id="employee"
                        value={limitForm.employeeId}
                        onChange={(e) => setLimitForm({ ...limitForm, employeeId: e.target.value })}
                        className="w-full p-2 border rounded-md"
                        required
                      >
                        <option value="">Select Employee</option>
                        {users
                          .filter((u: any) => u.role === "Employee")
                          .map((emp: any) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <Label htmlFor="limit">Referral Limit</Label>
                      <Input
                        id="limit"
                        type="number"
                        min="1"
                        value={limitForm.limit}
                        onChange={(e) => setLimitForm({ ...limitForm, limit: e.target.value })}
                        required
                      />
                    </div>
                    <Button type="submit">Set Limit</Button>
                  </form>

                  <div className="space-y-4 mt-6">
                    <h3>Current Limits</h3>
                    <div className="grid gap-2">
                      {users
                        .filter((u: any) => u.role === "Employee")
                        .map((emp: any) => {
                          const currentLimit = referralLimits[emp.id] ?? 5;
                          const usedCount = referrals.filter((r: any) => r.employeeId === emp.id).length;
                          return (
                            <div key={emp.id} className="flex items-center justify-between p-3 rounded-lg bg-white/6">
                              <div>
                                <h4 className="font-semibold">{emp.name}</h4>
                                <p className="text-sm muted-text">{emp.designation}</p>
                              </div>
                              <div className="text-right">
                                <p className="font-medium">{usedCount}/{currentLimit} referrals</p>
                                <p className="text-xs muted-text">{currentLimit - usedCount} remaining</p>
                              </div>
                            </div>
                          );
                        })}
                      {users.filter((u: any) => u.role === "Employee").length === 0 && (
                        <p className="muted-text">No employees found.</p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Change Password */}
            {activeView === "password" && (
              <Card>
                <CardHeader>
                  <CardTitle>Change Password</CardTitle>
                  <CardDescription>Update your account password</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handlePasswordChange} className="space-y-4">
                    <div>
                      <Label htmlFor="current">Current Password</Label>
                      <Input
                        id="current"
                        type="password"
                        value={passwordForm.current}
                        onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="new">New Password</Label>
                      <Input
                        id="new"
                        type="password"
                        value={passwordForm.new}
                        onChange={(e) => setPasswordForm({ ...passwordForm, new: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="confirm">Confirm New Password</Label>
                      <Input
                        id="confirm"
                        type="password"
                        value={passwordForm.confirm}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })}
                        required
                      />
                    </div>
                    <Button type="submit">Update Password</Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>
        </main>
      </div>

      {/* Force password change dialog for first login */}
      <Dialog open={isPasswordDialogOpen} onOpenChange={setIsPasswordDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
            <DialogDescription>You must change your password before continuing.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <Label htmlFor="currentPassword">Current Password</Label>
              <Input
                id="currentPassword"
                type="password"
                value={passwordForm.current}
                onChange={(e) => setPasswordForm({ ...passwordForm, current: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="newPassword">New Password</Label>
              <Input
                id="newPassword"
                type="password"
                value={passwordForm.new}
                onChange={(e) => setPasswordForm({ ...passwordForm, new: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="confirmPassword">Confirm New Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={passwordForm.confirm}
                onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })}
                required
              />
            </div>
            <Button type="submit" className="w-full">Update Password</Button>
          </form>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}

