/**
 * Fincentrix Super Admin Console
 * admin/admin.js
 */

const API_BASE = "http://127.0.0.1:3000/api";
const BACKEND_ORIGIN = API_BASE.replace(/\/api\/?$/, "");

const adminApp = {
    token: localStorage.getItem("fincentrix_admin_token"),
    user: JSON.parse(localStorage.getItem("fincentrix_admin_user") || "{}"),
    categories: [],
    loans: [],
    operators: [],
    pendingCardFile: null,
    pendingBannerFile: null,

    init() {
        if (!this.token || this.user.role !== "admin") {
            window.location.href = "login.html";
            return;
        }

        document.getElementById("adminName").textContent =
            `${this.user.fname || "Super"} ${this.user.lname || "Admin"}`.trim();
        document.getElementById("adminEmail").textContent = this.user.email || "";

        document.getElementById("logoutBtn").addEventListener("click", () => {
            localStorage.removeItem("fincentrix_admin_token");
            localStorage.removeItem("fincentrix_admin_user");
            window.location.href = "login.html";
        });

        document.getElementById("mobileMenuBtn")?.addEventListener("click", () => this.toggleSidebar(true));
        document.getElementById("closeSidebarBtn")?.addEventListener("click", () => this.toggleSidebar(false));
        document.getElementById("sidebarBackdrop")?.addEventListener("click", () => this.toggleSidebar(false));

        document.querySelectorAll(".nav-tab").forEach(btn => {
            btn.addEventListener("click", () => {
                this.switchTab(btn.dataset.tab);
                this.toggleSidebar(false);
            });
        });

        document.getElementById("loanForm").addEventListener("submit", (e) => this.saveLoan(e));
        document.getElementById("lf_image_file")?.addEventListener("change", (e) => this.handleLoanImageSelect(e, "card"));
        document.getElementById("lf_banner_file")?.addEventListener("change", (e) => this.handleLoanImageSelect(e, "banner"));
        document.getElementById("createOperatorForm").addEventListener("submit", (e) => this.createOperator(e));
        document.getElementById("assignCatForm").addEventListener("submit", (e) => this.saveCategories(e));

        this.loadOverview();
        this.loadLoans();
        this.loadOperators();
    },

    async api(path, options = {}) {
        const res = await fetch(`${API_BASE}${path}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${this.token}`,
                ...(options.headers || {})
            }
        });
        const data = await res.json();
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem("fincentrix_admin_token");
            window.location.href = "login.html";
            throw new Error(data.message || "Unauthorized");
        }
        if (!res.ok || !data.success) {
            throw new Error(data.message || "Request failed");
        }
        return data;
    },

    toast(msg, isError = false) {
        const el = document.getElementById("toast");
        el.textContent = msg;
        el.className = `fixed top-5 right-5 z-[300] px-4 py-3 rounded-xl shadow-lg text-xs font-bold text-white ${isError ? "bg-red-600" : "bg-emerald-600"}`;
        el.classList.remove("hidden");
        setTimeout(() => el.classList.add("hidden"), 3500);
    },

    formatINR(val) {
        return `₹${Number(val || 0).toLocaleString("en-IN")}`;
    },

    resolveAssetUrl(url) {
        if (!url) return "";
        if (/^https?:\/\//i.test(url)) return url;
        return `${BACKEND_ORIGIN}${url.startsWith("/") ? "" : "/"}${url}`;
    },

    handleLoanImageSelect(e, kind) {
        const file = e.target.files?.[0];
        const previewId = kind === "card" ? "lf_image_preview" : "lf_banner_preview";
        const previewEl = document.getElementById(previewId);

        if (!file) {
            if (kind === "card") this.pendingCardFile = null;
            else this.pendingBannerFile = null;
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            const fileObj = {
                fileName: file.name,
                mimeType: file.type || "image/jpeg",
                fileData: reader.result
            };
            if (kind === "card") this.pendingCardFile = fileObj;
            else this.pendingBannerFile = fileObj;

            if (previewEl) {
                previewEl.src = reader.result;
                previewEl.classList.remove("hidden");
            }
        };
        reader.readAsDataURL(file);
    },

    switchTab(tab) {
        document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
        document.getElementById(`tab-${tab}`)?.classList.remove("hidden");

        document.querySelectorAll(".nav-tab").forEach(b => {
            const active = b.dataset.tab === tab;
            b.className = `nav-tab w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer ${
                active ? "bg-blue-600 text-white" : "text-slate-300 hover:bg-slate-800/70"
            }`;
        });

        if (tab === "overview") this.loadOverview();
        if (tab === "loans") this.loadLoans();
        if (tab === "operators") this.loadOperators();
        if (tab === "applications") this.loadApplications();
    },

    toggleSidebar(open) {
        const sidebar = document.getElementById("adminSidebar");
        const backdrop = document.getElementById("sidebarBackdrop");
        if (!sidebar || !backdrop) return;
        sidebar.classList.toggle("-translate-x-full", !open);
        backdrop.classList.toggle("hidden", !open);
    },

    openModal(id) { document.getElementById(id)?.classList.remove("hidden"); },
    closeModal(id) { document.getElementById(id)?.classList.add("hidden"); },

    // 1. OVERVIEW
    async loadOverview() {
        try {
            const { data } = await this.api("/admin/overview");
            this.categories = data.categories || [];

            document.getElementById("kpiTotalApps").textContent = data.applications.total;
            document.getElementById("kpiAppBreakdown").textContent =
                `${data.applications.pending} pending • ${data.applications.rejected} rejected`;
            document.getElementById("kpiDisbursedVol").textContent = this.formatINR(data.applications.totalDisbursedVolume);
            document.getElementById("kpiDisbursedCount").textContent =
                `${data.applications.disbursed} disbursed • ${data.applications.closed} closed`;
            document.getElementById("kpiOperators").textContent = data.users.operators;
            document.getElementById("kpiCustomers").textContent = `${data.users.customers} registered borrowers`;
            document.getElementById("kpiProducts").textContent = data.products.total;
            document.getElementById("kpiProductsActive").textContent = `${data.products.active} active in catalog`;

            const tbody = document.getElementById("overviewOperatorsBody");
            tbody.innerHTML = data.operatorPerformance.map(op => `
                <tr class="hover:bg-slate-50">
                    <td class="px-5 py-3">
                        <div class="font-bold text-slate-900">${op.name}</div>
                        <div class="text-[11px] text-slate-400">${op.email}</div>
                    </td>
                    <td class="px-5 py-3 font-bold">${op.total_assigned}</td>
                    <td class="px-5 py-3"><span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">${op.active_queue}</span></td>
                    <td class="px-5 py-3 text-emerald-700 font-bold">${op.approved_count}</td>
                    <td class="px-5 py-3 text-red-600 font-bold">${op.rejected_count}</td>
                    <td class="px-5 py-3 font-mono font-bold">${this.formatINR(op.disbursed_volume)}</td>
                </tr>
            `).join("") || `<tr><td colspan="6" class="px-5 py-6 text-center text-slate-400">No operators found.</td></tr>`;
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    // 2. LOAN PRODUCTS
    async loadLoans() {
        try {
            const { data } = await this.api("/admin/loans");
            this.loans = data;
            const cats = [...new Set(data.map(l => l.category).filter(Boolean))];
            if (cats.length) this.categories = [...new Set([...this.categories, ...cats])].sort();

            const tbody = document.getElementById("loansTableBody");
            tbody.innerHTML = data.map(l => `
                <tr class="hover:bg-slate-50">
                    <td class="px-5 py-3">
                        <div class="flex items-center gap-3">
                            <img src="${this.resolveAssetUrl(l.image_url)}" alt="${l.name}" class="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100" />
                            <div>
                                <div class="font-bold text-slate-900">${l.name}</div>
                                <div class="text-[11px] text-slate-400 font-mono">${l.slug}</div>
                            </div>
                        </div>
                    </td>
                    <td class="px-5 py-3"><span class="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-[10px]">${l.category}</span></td>
                    <td class="px-5 py-3 font-mono">${this.formatINR(l.min_amount)} – ${this.formatINR(l.max_amount)}</td>
                    <td class="px-5 py-3">${l.min_interest_rate}%+ • ${l.min_tenure_months}–${l.max_tenure_months}m</td>
                    <td class="px-5 py-3 font-bold">${l.application_count}</td>
                    <td class="px-5 py-3">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${l.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}">
                            ${l.is_active ? "Active" : "Inactive"}
                        </span>
                    </td>
                    <td class="px-5 py-3 text-right space-x-2">
                        <button onclick="adminApp.openLoanModal(${l.id})" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">Edit</button>
                        <button onclick="adminApp.toggleLoan(${l.id})" class="px-2.5 py-1 rounded-lg ${l.is_active ? "bg-amber-50 text-amber-700 hover:bg-amber-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"} font-bold cursor-pointer">
                            ${l.is_active ? "Disable" : "Enable"}
                        </button>
                    </td>
                </tr>
            `).join("");
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    openLoanModal(loanId = null) {
        const loan = loanId ? this.loans.find(l => l.id === loanId) : null;
        document.getElementById("loanModalTitle").textContent = loan ? `Edit: ${loan.name}` : "Create Loan Product";
        document.getElementById("lf_id").value = loan?.id || "";
        document.getElementById("lf_name").value = loan?.name || "";
        document.getElementById("lf_category").value = loan?.category || "";
        document.getElementById("lf_desc").value = loan?.short_description || "";
        document.getElementById("lf_min_amt").value = loan?.min_amount ?? 50000;
        document.getElementById("lf_max_amt").value = loan?.max_amount ?? 2500000;
        document.getElementById("lf_min_rate").value = loan?.min_interest_rate ?? 8.99;
        document.getElementById("lf_max_rate").value = loan?.max_interest_rate ?? 13.5;
        document.getElementById("lf_min_ten").value = loan?.min_tenure_months ?? 12;
        document.getElementById("lf_max_ten").value = loan?.max_tenure_months ?? 60;
        document.getElementById("lf_badge").value = loan?.badge || "";
        document.getElementById("lf_fee").value = loan?.processing_fee_percentage ?? 1.0;

        this.pendingCardFile = null;
        this.pendingBannerFile = null;
        const cardInput = document.getElementById("lf_image_file");
        const bannerInput = document.getElementById("lf_banner_file");
        if (cardInput) cardInput.value = "";
        if (bannerInput) bannerInput.value = "";

        const cardPrev = document.getElementById("lf_image_preview");
        const bannerPrev = document.getElementById("lf_banner_preview");
        if (cardPrev) {
            if (loan?.image_url) {
                cardPrev.src = this.resolveAssetUrl(loan.image_url);
                cardPrev.classList.remove("hidden");
            } else {
                cardPrev.classList.add("hidden");
            }
        }
        if (bannerPrev) {
            if (loan?.banner_image_url) {
                bannerPrev.src = this.resolveAssetUrl(loan.banner_image_url);
                bannerPrev.classList.remove("hidden");
            } else {
                bannerPrev.classList.add("hidden");
            }
        }

        this.openModal("loanModal");
    },

    async saveLoan(e) {
        e.preventDefault();
        const id = document.getElementById("lf_id").value;
        const payload = {
            name: document.getElementById("lf_name").value,
            category: document.getElementById("lf_category").value,
            short_description: document.getElementById("lf_desc").value,
            min_amount: document.getElementById("lf_min_amt").value,
            max_amount: document.getElementById("lf_max_amt").value,
            min_interest_rate: document.getElementById("lf_min_rate").value,
            max_interest_rate: document.getElementById("lf_max_rate").value,
            min_tenure_months: document.getElementById("lf_min_ten").value,
            max_tenure_months: document.getElementById("lf_max_ten").value,
            badge: document.getElementById("lf_badge").value || null,
            processing_fee_percentage: document.getElementById("lf_fee").value,
            ...(this.pendingCardFile ? { image_file: this.pendingCardFile } : {}),
            ...(this.pendingBannerFile ? { banner_image_file: this.pendingBannerFile } : {})
        };

        try {
            if (id) {
                await this.api(`/admin/loans/${id}`, { method: "PUT", body: JSON.stringify(payload) });
                this.toast("Loan product updated.");
            } else {
                await this.api("/admin/loans", { method: "POST", body: JSON.stringify(payload) });
                this.toast("Loan product created.");
            }
            this.closeModal("loanModal");
            this.loadLoans();
            this.loadOverview();
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    async toggleLoan(id) {
        try {
            const res = await this.api(`/admin/loans/${id}/toggle`, { method: "PATCH" });
            this.toast(res.message);
            this.loadLoans();
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    // 3. OPERATORS & CATEGORIES
    async loadOperators() {
        try {
            const { data } = await this.api("/admin/operators");
            this.operators = data;

            const opFilter = document.getElementById("appOperatorFilter");
            if (opFilter) {
                opFilter.innerHTML = `<option value="all">All Operators</option>` +
                    data.map(op => `<option value="${op.id}">${op.name}</option>`).join("");
            }

            const tbody = document.getElementById("operatorsTableBody");
            tbody.innerHTML = data.map(op => `
                <tr class="hover:bg-slate-50">
                    <td class="px-5 py-3">
                        <div class="font-bold text-slate-900">${op.name}</div>
                        <div class="text-[11px] text-slate-400">${op.email}</div>
                    </td>
                    <td class="px-5 py-3 font-mono">${op.phone}</td>
                    <td class="px-5 py-3">
                        <div class="flex flex-wrap gap-1">
                            ${op.categories.length
                                ? op.categories.map(c => `<span class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px]">${c}</span>`).join("")
                                : `<span class="text-slate-400">General (Fallback)</span>`}
                        </div>
                    </td>
                    <td class="px-5 py-3">${op.activeLoad} active / ${op.totalAssigned} total</td>
                    <td class="px-5 py-3 text-right">
                        <button onclick="adminApp.openAssignCatModal(${op.id})" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold cursor-pointer">
                            Assign Categories
                        </button>
                    </td>
                </tr>
            `).join("");
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    renderCategoryCheckboxes(containerId, selected = []) {
        const box = document.getElementById(containerId);
        const cats = this.categories.length ? this.categories : [
            "ASSET", "BUSINESS", "EDUCATION", "HEALTHCARE", "LIFESTYLE", "PERSONAL FINANCE", "PROPERTY", "VEHICLE"
        ];
        box.innerHTML = cats.map(c => `
            <label class="flex items-center gap-2 p-2 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input type="checkbox" value="${c}" ${selected.includes(c) ? "checked" : ""} class="accent-blue-600" />
                <span class="font-semibold text-[11px]">${c}</span>
            </label>
        `).join("");
    },

    openCreateOperatorModal() {
        document.getElementById("createOperatorForm").reset();
        this.renderCategoryCheckboxes("createOpCategoriesBox", []);
        this.openModal("createOperatorModal");
    },

    async createOperator(e) {
        e.preventDefault();
        const categories = [...document.querySelectorAll("#createOpCategoriesBox input:checked")].map(i => i.value);
        try {
            const res = await this.api("/admin/operators", {
                method: "POST",
                body: JSON.stringify({
                    fname: document.getElementById("op_fname").value,
                    lname: document.getElementById("op_lname").value,
                    email: document.getElementById("op_email").value,
                    phone: document.getElementById("op_phone").value,
                    password: document.getElementById("op_password").value,
                    categories
                })
            });
            this.toast(res.message);
            this.closeModal("createOperatorModal");
            this.loadOperators();
            this.loadOverview();
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    openAssignCatModal(opId) {
        const op = this.operators.find(o => o.id === opId);
        if (!op) return;
        document.getElementById("ac_operator_id").value = op.id;
        document.getElementById("assignCatTitle").textContent = `Assign Categories — ${op.name}`;
        this.renderCategoryCheckboxes("assignCatBox", op.categories);
        this.openModal("assignCatModal");
    },

    async saveCategories(e) {
        e.preventDefault();
        const opId = document.getElementById("ac_operator_id").value;
        const categories = [...document.querySelectorAll("#assignCatBox input:checked")].map(i => i.value);
        try {
            const res = await this.api(`/admin/operators/${opId}/categories`, {
                method: "PUT",
                body: JSON.stringify({ categories })
            });
            this.toast(res.message);
            this.closeModal("assignCatModal");
            this.loadOperators();
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    // 4. APPLICATIONS & OPERATOR AUDIT
    async loadApplications() {
        try {
            const status = document.getElementById("appStatusFilter").value;
            const operatorId = document.getElementById("appOperatorFilter").value;
            const search = document.getElementById("appSearchInput").value.trim();
            const qs = new URLSearchParams({ status, operatorId, search }).toString();

            const { data } = await this.api(`/admin/applications?${qs}`);
            const tbody = document.getElementById("applicationsTableBody");

            tbody.innerHTML = data.map(a => `
                <tr class="hover:bg-slate-50">
                    <td class="px-5 py-3">
                        <div class="font-mono font-bold text-slate-900">${a.application_ref}</div>
                        <div class="text-[11px] text-slate-500">${a.loan_name} (${a.loan_category})</div>
                    </td>
                    <td class="px-5 py-3">
                        <div class="font-bold">${a.applicant_name || "--"}</div>
                        <div class="text-[11px] text-slate-400">${a.applicant_phone || ""}</div>
                    </td>
                    <td class="px-5 py-3 font-mono font-bold">${this.formatINR(a.requested_amount)}</td>
                    <td class="px-5 py-3">${a.assigned_operator_name || '<span class="text-slate-400">Unassigned</span>'}</td>
                    <td class="px-5 py-3">
                        ${a.ai_verdict
                            ? `<span class="font-bold">${a.ai_verdict}</span> <span class="text-slate-400">(Risk ${a.fraud_risk_score ?? "--"})</span>`
                            : `<span class="text-slate-400">${a.ai_status}</span>`}
                    </td>
                    <td class="px-5 py-3">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 uppercase">${a.status}</span>
                    </td>
                    <td class="px-5 py-3 text-right">
                        <button onclick="adminApp.openAuditModal(${a.id})" class="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold cursor-pointer">
                            Inspect Audit
                        </button>
                    </td>
                </tr>
            `).join("") || `<tr><td colspan="7" class="px-5 py-6 text-center text-slate-400">No applications found.</td></tr>`;
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    async openAuditModal(appId) {
        try {
            const { data } = await this.api(`/admin/applications/${appId}`);
            const { application: app, applicant, documents, aiEvaluation } = data;

            document.getElementById("auditModalTitle").textContent = `Audit Dossier: ${app.application_ref}`;
            document.getElementById("auditModalSub").textContent = `${app.loan_name} • Status: ${app.status.toUpperCase()}`;

            const opOptions = this.operators.map(op =>
                `<option value="${op.id}" ${Number(op.id) === Number(app.assigned_operator_id) ? "selected" : ""}>${op.name}</option>`
            ).join("");

            document.getElementById("auditModalBody").innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <h4 class="font-extrabold text-slate-900">Applicant Profile</h4>
                        <p><strong>Name:</strong> ${applicant.fname || ""} ${applicant.lname || ""}</p>
                        <p><strong>Email / Phone:</strong> ${applicant.email || "--"} / ${applicant.phone || "--"}</p>
                        <p><strong>Income / CIBIL:</strong> ${this.formatINR(applicant.monthly_income)} / ${applicant.cibil_score || "--"}</p>
                        <p><strong>Requested:</strong> ${this.formatINR(app.requested_amount)} for ${app.requested_tenure_months} months</p>
                    </div>
                    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <h4 class="font-extrabold text-slate-900">Operator Process &amp; Reassignment</h4>
                        <p><strong>Assigned Operator:</strong> ${app.assigned_operator_name || "Unassigned"}</p>
                        <p><strong>Operator Remarks:</strong> ${app.operator_remarks || "None recorded"}</p>
                        <p><strong>Sanctioned Terms:</strong> ${app.sanctioned_amount ? `${this.formatINR(app.sanctioned_amount)} @ ${app.sanctioned_interest_rate}%` : "--"}</p>
                        <div class="flex items-center gap-2 pt-1">
                            <select id="reassignSelect" class="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white">${opOptions}</select>
                            <button onclick="adminApp.reassign(${app.id})" class="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">Reassign</button>
                        </div>
                    </div>
                </div>

                <div class="p-4 rounded-xl border border-slate-200 space-y-1.5">
                    <h4 class="font-extrabold text-slate-900">AI Underwriter &amp; Fraud Audit</h4>
                    ${aiEvaluation ? `
                        <p><strong>AI Verdict:</strong> ${aiEvaluation.ai_verdict} • <strong>Fraud Risk:</strong> ${aiEvaluation.fraud_risk_score}/100 • <strong>FOIR:</strong> ${aiEvaluation.foir_percentage}%</p>
                        <p><strong>Doc Authenticity:</strong> ${aiEvaluation.document_authenticity_verdict}</p>
                        <p class="text-slate-600">${aiEvaluation.verdict_summary}</p>
                    ` : `<p class="text-slate-400">AI evaluation not completed yet.</p>`}
                </div>

                <div class="p-4 rounded-xl border border-slate-200 space-y-2">
                    <h4 class="font-extrabold text-slate-900">KYC Document Verification Trail</h4>
                    ${documents.length ? documents.map(d => `
                        <div class="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                            <div>
                                <span class="font-bold uppercase">${d.document_type}</span>
                                <span class="text-slate-400 ml-2">${d.file_name}</span>
                                ${d.reviewer_remarks ? `<div class="text-[11px] text-slate-500">Remarks: ${d.reviewer_remarks}</div>` : ""}
                            </div>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 uppercase">${d.verification_status}</span>
                        </div>
                    `).join("") : `<p class="text-slate-400">No documents uploaded.</p>`}
                </div>
            `;

            this.openModal("auditModal");
        } catch (err) {
            this.toast(err.message, true);
        }
    },

    async reassign(appId) {
        const operator_id = document.getElementById("reassignSelect").value;
        try {
            const res = await this.api(`/admin/applications/${appId}/reassign`, {
                method: "POST",
                body: JSON.stringify({ operator_id })
            });
            this.toast(res.message);
            this.closeModal("auditModal");
            this.loadApplications();
            this.loadOverview();
        } catch (err) {
            this.toast(err.message, true);
        }
    }
};

document.addEventListener("DOMContentLoaded", () => adminApp.init());
