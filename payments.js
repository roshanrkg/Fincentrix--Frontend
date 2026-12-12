/**
 * Fincentrix - Customer Payments & Receipts Controller
 * payments.js
 */

(function () {
    "use strict";

    const API_BASE = "http://localhost:3000/api";
    const token = localStorage.getItem("fincentrix_token");

    if (!token) {
        window.location.replace("index.html");
        return;
    }

    let allPayments = [];

    const tbody = document.getElementById("paymentsTableBody");
    const emptyState = document.getElementById("paymentsEmptyState");
    const searchInput = document.getElementById("paymentSearchInput");
    const methodFilter = document.getElementById("paymentMethodFilter");

    const receiptModal = document.getElementById("receiptModal");
    const closeReceiptModalBtn = document.getElementById("closeReceiptModalBtn");
    const receiptDoneBtn = document.getElementById("receiptDoneBtn");
    const printReceiptBtn = document.getElementById("printReceiptBtn");

    function formatINR(val) {
        const num = Number(val || 0);
        if (!Number.isFinite(num)) return "₹0.00";
        return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function formatDateTime(iso) {
        if (!iso) return "--";
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function formatDate(iso) {
        if (!iso) return "--";
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }

    function formatMethodLabel(method) {
        const m = String(method || "RAZORPAY").toUpperCase();
        if (m.includes("UPI")) return "Razorpay UPI";
        if (m.includes("NETBANKING")) return "Net Banking";
        if (m.includes("CARD")) return "Card / Wallet";
        return m;
    }

    async function loadPayments() {
        try {
            const res = await fetch(`${API_BASE}/loans/my-payments`, {
                headers: { "Authorization": `Bearer ${token}` }
            });

            if (res.status === 401) {
                localStorage.removeItem("fincentrix_token");
                localStorage.removeItem("fincentrix_user");
                window.location.replace("index.html");
                return;
            }

            const json = await res.json();
            if (!res.ok || !json.success) {
                throw new Error(json.message || "Failed to load payment history.");
            }

            const summary = json.summary || {};
            allPayments = json.data || [];

            const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
            setTxt("kpiTotalPaid", formatINR(summary.total_paid_amount));
            setTxt("kpiPrincipalPaid", formatINR(summary.total_principal_paid));
            setTxt("kpiInterestPaid", formatINR(summary.total_interest_paid));
            setTxt("kpiPaymentCount", String(summary.total_payments_count || 0));

            renderPayments();
        } catch (err) {
            console.error("Error loading payments:", err);
            if (tbody) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="7" class="py-10 text-center text-rose-500 font-medium">
                            <i class="fa-solid fa-circle-exclamation mr-1.5"></i>${err.message || "Could not load payment history."}
                        </td>
                    </tr>
                `;
            }
        }
    }

    function renderPayments() {
        const query = (searchInput?.value || "").trim().toLowerCase();
        const methodVal = (methodFilter?.value || "ALL").toUpperCase();

        const filtered = allPayments.filter((p) => {
            const matchesMethod = methodVal === "ALL" || String(p.payment_method || "").toUpperCase().includes(methodVal);
            if (!matchesMethod) return false;

            if (!query) return true;
            const hay = [
                p.loan_name,
                p.application_ref,
                p.transaction_ref,
                p.razorpay_payment_id,
                p.razorpay_order_id,
                p.payment_method,
                p.installment_no ? `emi #${p.installment_no}` : ""
            ].join(" ").toLowerCase();
            return hay.includes(query);
        });

        if (allPayments.length === 0) {
            if (tbody) tbody.innerHTML = "";
            if (emptyState) emptyState.classList.remove("hidden");
            return;
        }

        if (emptyState) emptyState.classList.add("hidden");

        if (filtered.length === 0) {
            if (tbody) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="7" class="py-10 text-center text-slate-400">
                            No payments match your search or filter.
                        </td>
                    </tr>
                `;
            }
            return;
        }

        if (tbody) {
            tbody.innerHTML = filtered.map((p) => {
                const instBadge = p.installment_no
                    ? `<span class="px-2 py-0.5 rounded-md bg-blue-50 text-primary font-mono font-bold text-[10px]">EMI #${p.installment_no}</span>`
                    : "";
                const lateFeeNote = Number(p.late_fee || 0) > 0
                    ? `<span class="block text-[10px] text-rose-500">+ Late Fee ${formatINR(p.late_fee)}</span>`
                    : "";

                return `
                    <tr class="hover:bg-slate-50/80 transition">
                        <td class="py-3.5 px-5 whitespace-nowrap">
                            <span class="font-semibold text-navy block">${formatDateTime(p.paid_at)}</span>
                            <span class="text-[10px] text-slate-400">Due: ${formatDate(p.due_date)}</span>
                        </td>
                        <td class="py-3.5 px-4">
                            <div class="flex items-center gap-2">
                                <span class="font-bold text-navy">${p.loan_name}</span>
                                ${instBadge}
                            </div>
                            <span class="text-[10px] font-mono text-slate-500">Ref: ${p.application_ref}</span>
                        </td>
                        <td class="py-3.5 px-4 text-right font-mono whitespace-nowrap">
                            <span class="text-navy font-semibold block">P: ${formatINR(p.principal_component)}</span>
                            <span class="text-[10px] text-slate-500">I: ${formatINR(p.interest_component)}</span>
                            ${lateFeeNote}
                        </td>
                        <td class="py-3.5 px-4 text-right font-mono font-extrabold text-navy whitespace-nowrap">
                            ${formatINR(p.total_amount)}
                        </td>
                        <td class="py-3.5 px-4">
                            <span class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700">
                                <i class="fa-solid fa-shield-halved text-emerald-500 text-[10px]"></i>
                                ${formatMethodLabel(p.payment_method)}
                            </span>
                            <span class="block text-[10px] font-mono text-primary">${p.transaction_ref}</span>
                            ${p.razorpay_payment_id ? `<span class="block text-[10px] font-mono text-slate-400">${p.razorpay_payment_id}</span>` : ""}
                        </td>
                        <td class="py-3.5 px-4 text-center whitespace-nowrap">
                            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                <i class="fa-solid fa-check text-[9px]"></i>Verified
                            </span>
                        </td>
                        <td class="py-3.5 px-5 text-right whitespace-nowrap">
                            <button type="button" data-receipt-ref="${p.transaction_ref}"
                                class="view-receipt-btn px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-primary hover:text-primary text-[11px] font-bold text-navy transition cursor-pointer">
                                <i class="fa-solid fa-receipt mr-1"></i>Receipt
                            </button>
                        </td>
                    </tr>
                `;
            }).join("");

            tbody.querySelectorAll(".view-receipt-btn").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const ref = btn.dataset.receiptRef;
                    const item = allPayments.find((x) => x.transaction_ref === ref);
                    if (item) openReceiptModal(item);
                });
            });
        }
    }

    function openReceiptModal(p) {
        if (!receiptModal) return;
        const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

        setTxt("rmTxnRef", p.transaction_ref || "--");
        setTxt("rmLoanName", p.loan_name || "Loan Repayment");
        setTxt("rmAppRef", `Ref: ${p.application_ref || "--"}`);
        setTxt("rmTotalAmount", formatINR(p.total_amount));
        setTxt("rmInstallment", p.installment_no ? `EMI #${p.installment_no}` : "EMI Payment");
        setTxt("rmPaidAt", formatDateTime(p.paid_at));
        setTxt("rmDueDate", formatDate(p.due_date));
        setTxt("rmPrincipal", formatINR(p.principal_component));
        setTxt("rmInterest", formatINR(p.interest_component));
        setTxt("rmLateFee", formatINR(p.late_fee));
        setTxt("rmClosingBal", formatINR(p.closing_balance));
        setTxt("rmMethod", formatMethodLabel(p.payment_method));
        setTxt("rmRzpPaymentId", p.razorpay_payment_id || "Direct Ledger Settlement");
        setTxt("rmLedgerRef", p.transaction_ref || "--");

        receiptModal.classList.remove("opacity-0", "invisible");
        receiptModal.querySelector("div").classList.remove("scale-95");
        receiptModal.querySelector("div").classList.add("scale-100");
        document.body.classList.add("overflow-hidden");
    }

    function closeReceiptModal() {
        if (!receiptModal) return;
        receiptModal.classList.add("opacity-0", "invisible");
        receiptModal.querySelector("div").classList.remove("scale-100");
        receiptModal.querySelector("div").classList.add("scale-95");
        document.body.classList.remove("overflow-hidden");
    }

    if (closeReceiptModalBtn) closeReceiptModalBtn.addEventListener("click", closeReceiptModal);
    if (receiptDoneBtn) receiptDoneBtn.addEventListener("click", closeReceiptModal);
    if (printReceiptBtn) printReceiptBtn.addEventListener("click", () => window.print());
    if (receiptModal) {
        receiptModal.addEventListener("click", (e) => {
            if (e.target === receiptModal) closeReceiptModal();
        });
    }
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && receiptModal && !receiptModal.classList.contains("invisible")) {
            closeReceiptModal();
        }
    });

    if (searchInput) searchInput.addEventListener("input", renderPayments);
    if (methodFilter) methodFilter.addEventListener("change", renderPayments);

    loadPayments();
})();
