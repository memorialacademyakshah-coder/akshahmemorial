"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Query } from "appwrite";
import { account, databases } from "@/lib/appwrite";

const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;
const BASE = "/login/institute/manage-student/fees";
const PAGE_SIZE = 100;

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

// If your admissions collection uses a different field name,
// add it to the matching list below.
const studentFields = [
  ["Student Name", ["studentName"]],
  ["Roll Number", ["rollNumber"]],
  ["Class", ["className"]],
  ["Course", ["courseName"]],
  ["Father's Name", ["fatherName", "fathersName", "fatherFullName", "father_name"]],
  ["Admission Number", ["admissionNumber", "admissionNo"]],
  ["Admission Date", ["admissionDate"]],
  ["Phone", ["studentMobile", "mobileNumber", "phoneNumber", "mobile", "phone"]],
  ["Student Email", ["studentEmail", "email"]],
];

async function loadCollection(collection, owner) {
  const all = [];
  let cursor;

  while (true) {
    const queries = [
      Query.equal("createdById", owner),
      Query.orderAsc("$id"),
      Query.limit(PAGE_SIZE),
    ];

    if (cursor) {
      queries.push(Query.cursorAfter(cursor));
    }

    const { documents } = await databases.listDocuments(
      DATABASE_ID,
      collection,
      queries
    );

    for (const doc of documents) {
      all.push(doc);
    }

    if (documents.length < PAGE_SIZE) {
      return all;
    }

    cursor = documents[documents.length - 1].$id;
  }
}

function paymentDate(payment) {
  return payment.paymentDate || payment.createdAt || payment.$createdAt || "";
}

function amount(value) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) {
    throw new Error("Invalid fee amount");
  }

  return number;
}

function buildRecords(admissions, payments) {
  const byAdmission = new Map();

  for (const payment of payments) {
    if (!byAdmission.has(payment.admissionId)) {
      byAdmission.set(payment.admissionId, []);
    }

    byAdmission.get(payment.admissionId).push(payment);
  }

  return admissions.map((admission) => {
    const history = byAdmission.get(admission.$id) || [];

    // Add installments in paise before converting back to rupees.
    const paidPaise = history.reduce(
      (sum, payment) => sum + Math.round(amount(payment.paymentAmount) * 100),
      0
    );

    const total = amount(admission.totalFees);
    const paid = paidPaise / 100;
    const balance = Math.round((total - paid) * 100) / 100;

    return { ...admission, total, paid, balance, history };
  });
}

function studentDetails(student) {
  return studentFields.map(([, keys]) => {
    const key = keys.find(
      (field) => student?.[field] != null && student[field] !== ""
    );

    // Keep identifiers such as roll number "001" as text in Excel.
    return key ? String(student[key]) : "";
  });
}

function makeSheet(book, name, headers, moneyColumns) {
  const sheet = book.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = headers.map((header) => ({
    header,
    width: /ID|Name|Notes|Email|Date|Course/.test(header) ? 30 : 18,
  }));

  for (const position of moneyColumns) {
    sheet.getColumn(position).numFmt = '"₹"#,##0.00';
  }

  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF214765" },
  };

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headers.length },
  };

  return sheet;
}

async function downloadWorkbook(records, payments) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();

  const moneyFormat = '"₹"#,##0.00';
  const studentsById = new Map(
    records.map((student) => [student.$id, student])
  );

  function styleHeader(row, color = "FF1E3A5F") {
    row.height = 26;

    row.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: color },
      };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
  }

  // FIRST SHEET: dashboard totals and fees for every student.
  const feesSheet = workbook.addWorksheet("Student Fees", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 4 }],
  });

  const totals = records.reduce(
    (sum, student) => ({
      total: sum.total + Math.round(student.total * 100),
      paid: sum.paid + Math.round(student.paid * 100),
      balance: sum.balance + Math.round(student.balance * 100),
    }),
    { total: 0, paid: 0, balance: 0 }
  );

  const summaryHeader = feesSheet.addRow([
    "Total Fees",
    "Paid Fees",
    "Balance Fees",
  ]);
  styleHeader(summaryHeader);

  const summaryValues = feesSheet.addRow([
    totals.total / 100,
    totals.paid / 100,
    totals.balance / 100,
  ]);

  summaryValues.height = 28;
  summaryValues.eachCell((cell, column) => {
    const colors = ["FF1D4ED8", "FF15803D", "FFB91C1C"];
    cell.numFmt = moneyFormat;
    cell.font = {
      bold: true,
      size: 13,
      color: { argb: colors[column - 1] },
    };
  });

  feesSheet.addRow([]);

  const studentHeader = feesSheet.addRow([
    "Student Name",
    "Roll Number",
    "Total Fees",
    "Paid",
    "Balance",
    "Class",
    "Course",
    "Father's Name",
    "No. of Payments",
    "Admission Number",
    "Admission Date",
    "Phone",
    "Student Email",
    "Admission ID",
  ]);

  styleHeader(studentHeader);

  const studentWidths = [28, 18, 20, 18, 18, 14, 36, 28, 18, 22, 26, 20, 32, 34];
  studentWidths.forEach((width, index) => {
    feesSheet.getColumn(index + 1).width = width;
  });

  for (const student of records) {
    // Uses the studentDetails helper already in your fees list page.
    const [
      name,
      roll,
      className,
      course,
      father,
      admissionNumber,
      admissionDate,
      phone,
      email,
    ] = studentDetails(student);

    const row = feesSheet.addRow([
      name,
      roll,
      student.total,     // Same value as Total Fees on the page
      student.paid,      // Sum of all installments
      student.balance,   // Total fees minus all installments
      className,
      course,
      father,
      student.history.length,
      admissionNumber,
      admissionDate,
      phone,
      email,
      student.$id,
    ]);

    // Store fees as numbers so Excel can sum, sort, and filter them.
    for (const column of [3, 4, 5]) {
      row.getCell(column).numFmt = moneyFormat;
    }

    row.getCell(4).font = { color: { argb: "FF15803D" } };
    row.getCell(5).font = { color: { argb: "FFB91C1C" } };
  }

  feesSheet.autoFilter = {
    from: { row: studentHeader.number, column: 1 },
    to: { row: studentHeader.number, column: studentHeader.cellCount },
  };

  // SECOND SHEET: one row per installment.
  const historySheet = workbook.addWorksheet("Payment History", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const paymentHeader = historySheet.addRow([
    "Student Name",
    "Roll Number",
    "Payment Amount",
    "Payment Date",
    "Payment Mode",
    "Notes",
    "Class",
    "Course",
    "Father's Name",
    "Payment ID",
    "Admission ID",
  ]);

  styleHeader(paymentHeader);

  const paymentWidths = [28, 18, 20, 30, 20, 40, 14, 36, 28, 34, 34];
  paymentWidths.forEach((width, index) => {
    historySheet.getColumn(index + 1).width = width;
  });

  for (const payment of payments) {
    const student = studentsById.get(payment.admissionId);
    const [name, roll, className, course, father] = studentDetails(student);

    const row = historySheet.addRow([
      name || payment.studentName || "",
      roll,
      amount(payment.paymentAmount),
      paymentDate(payment),
      payment.paymentMode || "",
      payment.notes || "",
      className,
      course || payment.course || "",
      father,
      payment.$id,
      payment.admissionId,
    ]);

    row.getCell(3).numFmt = moneyFormat;
  }

  historySheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: paymentHeader.cellCount },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `Student-Fees-${new Date().toLocaleDateString("en-CA")}.xlsx`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export default function PaymentList() {
  const router = useRouter();

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const user = await account.get();

        const [admissions, payments] = await Promise.all([
          loadCollection("student_admissions", user.$id),
          loadCollection("student_payments", user.$id),
        ]);

        // Sort before grouping so View Receipt opens the latest payment.
        payments.sort((a, b) => {
          const first = Date.parse(paymentDate(a)) || 0;
          const second = Date.parse(paymentDate(b)) || 0;

          return first - second || a.$id.localeCompare(b.$id);
        });

        const records = buildRecords(admissions, payments);

        if (active) {
          setData({ records, payments });
        }
      } catch (err) {
        console.error("Payment list error", err);

        if (active) {
          setError("Could not load the complete fees list. Refresh to try again.");
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, []);

  async function handleDownload() {
    if (!data || exporting) return;

    setExporting(true);
    setError("");

    try {
      await downloadWorkbook(data.records, data.payments);
    } catch (err) {
      console.error("Excel export error", err);
      setError("Could not create the Excel file. Please try downloading again.");
    } finally {
      setExporting(false);
    }
  }

  const records = data?.records || [];
  const search = searchTerm.trim().toLowerCase();

  const visible = records.filter((student) =>
    [student.studentName, student.rollNumber, student.className].some((value) =>
      String(value ?? "").toLowerCase().includes(search)
    )
  );

  const cards = [
    ["Total Fees", "total", "from-blue-500 to-blue-700"],
    ["Paid Fees", "paid", "from-green-500 to-green-700"],
    ["Balance Fees", "balance", "from-red-500 to-red-700"],
  ];

  return (
    <div className="p-4 md:p-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold">Student Payments</h2>

        <input
          type="text"
          aria-label="Search students"
          placeholder="Search by Name, Roll No or Class"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-80 max-w-full rounded-md border px-4 py-2"
        />

        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => router.push(`${BASE}/add`)}
            className="rounded-md bg-blue-600 px-4 py-2 text-white"
          >
            Add New Payment
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!data || exporting}
            className="rounded-md bg-green-700 px-4 py-2 text-white hover:bg-green-800 disabled:opacity-50"
          >
            {exporting ? "Preparing Excel…" : "Download Excel"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 text-red-700">
          {error}
        </p>
      )}

      <div className="mb-8 grid gap-5 md:grid-cols-3">
        {cards.map(([title, key, color]) => (
          <div
            key={key}
            className={`rounded-2xl bg-gradient-to-r p-6 text-white shadow-lg ${color}`}
          >
            <p className="text-sm">{title}</p>
            <p className="mt-2 text-3xl font-bold">
              {data
                ? currency.format(records.reduce((sum, row) => sum + row[key], 0))
                : "—"}
            </p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-3xl border bg-white shadow-xl">
        <table className="w-full">
          <thead className="bg-gradient-to-r from-yellow-300 to-yellow-200 text-gray-800">
            <tr>
              {[
                "#", "Student Name", "Roll No", "Class", "Course",
                "Total Fees", "Paid", "Balance", "Action",
              ].map((heading) => (
                <th key={heading} className="border p-4">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {visible.length === 0 && (
              <tr>
                <td colSpan={9} className="p-10 text-center text-gray-500">
                  {data
                    ? "No matching students"
                    : error
                      ? "Fees unavailable"
                      : "Loading fees…"}
                </td>
              </tr>
            )}

            {visible.map((student, index) => {
              const lastPayment = student.history[student.history.length - 1];

              return (
                <tr key={student.$id} className="hover:bg-blue-50">
                  <td className="border p-4">{index + 1}</td>
                  <td className="border p-4 font-semibold">{student.studentName}</td>
                  <td className="border p-4">{student.rollNumber ?? "—"}</td>
                  <td className="border p-4">{student.className || "—"}</td>
                  <td className="border p-4">{student.courseName || "—"}</td>

                  <td className="border p-4 text-center font-semibold">
                    {currency.format(student.total)}
                  </td>
                  <td className="border p-4 text-center font-semibold text-green-600">
                    {currency.format(student.paid)}
                  </td>
                  <td className="border p-4 text-center font-semibold text-red-600">
                    {currency.format(student.balance)}
                  </td>

                  <td className="border p-4 text-center">
                    {lastPayment ? (
                      <button
                        type="button"
                        onClick={() => router.push(`${BASE}/receipt/${lastPayment.$id}`)}
                        className="rounded-xl bg-blue-600 px-4 py-2 text-white"
                      >
                        View Receipt
                      </button>
                    ) : (
                      <span className="text-sm text-gray-400">No Receipt</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}