"use client";

import { useEffect, useState, useRef } from "react";
import QRCode from "react-qr-code";
import * as htmlToImage from "html-to-image";

const BUCKET_ID = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID;

export default function PrintHallTicket() {

  const [students, setStudents] = useState([]);
  const [exam, setExam] = useState(null);
  const [franchise, setFranchise] = useState(null);

  const printRef = useRef();

  useEffect(() => {

    const s = localStorage.getItem("hallticketStudents");
    const e = localStorage.getItem("hallticketExam");
    const f = localStorage.getItem("hallticketFranchise");

    if (s) setStudents(JSON.parse(s));
    if (e) setExam(JSON.parse(e));
    if (f) setFranchise(JSON.parse(f));

  }, []);

  const printPage = () => {
    window.print();
  };

  // ✅ IMAGE TO BASE64
  const toBase64 = async (url) => {

    const res = await fetch(url);
    const blob = await res.blob();

    return new Promise((resolve) => {

      const reader = new FileReader();

      reader.onloadend = () => resolve(reader.result);

      reader.readAsDataURL(blob);

    });

  };


    const formatDOB = (dob) => {
    if (!dob) return "";

    // Appwrite date usually comes as YYYY-MM-DD
    const parts = dob.split("-");

    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    return dob;
  };

  // ✅ DOWNLOAD
  const handleDownload = async () => {

    try {

      const node = printRef.current;

      const images = node.querySelectorAll("img");

      for (let img of images) {

        const src = img.src;

        if (!src.startsWith("data:")) {

          try {

            const base64 = await toBase64(src);

            img.src = base64;

          } catch (err) {
            console.log(err);
          }

        }

      }

        // ==============================
  // FORMAT DATE OF BIRTH
  // ==============================

      const dataUrl = await htmlToImage.toPng(node, {
        quality: 1,
        pixelRatio: 3,
        cacheBust: true,
        width: node.scrollWidth,
        height: node.scrollHeight,
      });

      const link = document.createElement("a");

      link.download = `hall-ticket.png`;

      link.href = dataUrl;

      link.click();

    } catch (err) {

      console.log("DOWNLOAD ERROR:", err);

    }

  };

  if (!exam) {
    return (
      <div className="p-10 bg-black text-white min-h-screen">
        Loading...
      </div>
    );
  }

  return (

    <div className="p-6 bg-black min-h-screen text-white">

      <div className="flex gap-4 mb-6">

        <button
          onClick={printPage}
          className="bg-orange-500 hover:bg-orange-600 text-black font-semibold px-6 py-2 rounded"
        >
          Print Hall Ticket
        </button>

        <button
          onClick={handleDownload}
          className="bg-green-600 hover:bg-green-700 text-white font-semibold px-6 py-2 rounded"
        >
          Download Hall Ticket       
</button>
      </div>

      <div ref={printRef}>

        {students.map((student, index) => {

          // ✅ PHOTO
          const photoUrl = student.photoId
            ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`
            : null;

          const signatureUrl = student.signatureId
            ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.signatureId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`
            : null;

          const franchiseSign = franchise?.signature || null;

          return (

            <div
              key={index}
              className="relative w-[800px] h-[1100px] mb-10 bg-white text-black"
            >

              {/* BACKGROUND TEMPLATE */}
              <img
                src="/admit.png"
                className="absolute top-0 left-0 w-full h-full"
              />

              {/* QR CODE */}
              {/* <div className="absolute bottom-[160px] left-[100px] bg-white p-2">
                <QRCode
                  value={`${window.location.origin}/verify-student/${student.$id}`}
                  size={90}
                />
              </div> */}

              {/* FRANCHISE LOGO */}
         {/* {franchise?.logo && (
  <div className="absolute top-[5px] left-[350px] w-[135px] h-[135px] overflow-hidden bg-white rounded-full border-4 border-white flex items-center justify-center shadow-md">
    <img
      src={franchise.logo}
      className="w-full h-full object-cover rounded-full"
      alt="Institute Logo"
    />
  </div>
)} */}

              {/* FRANCHISE NAME */}
              {/* <div className="absolute top-[140px] w-full text-center text-2xl font-bold text-red-700">
                {franchise?.instituteName || ""}
              </div> */}

              {/* PHOTO */}
              {photoUrl && (
                <img
                  src={photoUrl}
                  className="absolute top-[403px] left-[598px] w-[160px] h-[170px] object-cover"
                />
              )}

              {/* COURSE NAME */}
                          <div className="absolute top-[430px] left-[230px] text-lg font-bold">
  {student.className || student.courseName || ""}
</div>

              {/* STUDENT NAME */}
              <div className="absolute top-[400px] left-[230px] text-[18px] font-bold">
                {student.studentName}
              </div>
              {/* ROLL NUMBER */}

<div className="absolute top-[468px] left-[230px] text-lg font-bold">
     {student.rollNumber || ""}
</div>

              {/* FATHER NAME */}
              <div className="absolute top-[537px] left-[290px] text-[18px] font-bold">
                {student.fatherName}
              </div>

  {/* =========================================
                  DATE OF BIRTH
              ========================================= */}
              <div className="absolute top-[500px] left-[230px] text-[18px] font-bold">
                {formatDOB(student.dob)}
              </div>

              <div className="absolute top-[435px] left-[460px] text-[18px] font-bold">
                {student.batch || ""}
              </div>

              {/* COURSE DURATION */}
              {/* <div className="absolute top-[300px] left-[330px]">
                {exam.duration || student.duration || "N/A"}
              </div> */}


              {/* SURNAME */}
              {/* <div className="absolute top-[504px] left-[160px]">
                {student.surname} 
              </div> */}

              {/* MOTHER NAME */}
              {/* <div className="absolute top-[546px] left-[180px]">
                {student.motherName}
              </div> */}


              {/* =========================================
                  SECTION
                  Using Batch as Section
              ========================================= */}
              {/* USERNAME */}
              {/* <div className="absolute top-[345px] left-[350px]">
                                {student.studentName}
              </div> */}

              {/* PASSWORD */}
              {/* <div className="absolute top-[370px] left-[350px]">
                {student.password}
              </div> */}

              {/* EXAM DATE */}
              {/* <div className="absolute top-[415px] left-[470px]">
                {exam.examDate}
              </div> */}

              {/* EXAM TIME */}
              {/* <div className="absolute top-[460px] left-[490px]">
                {exam.startTime} - {exam.endTime}
              </div> */}

              {/* DURATION */}
              {/* <div className="absolute top-[502px] left-[510px]">
                {exam.duration || student.duration || "N/A"}
              </div> */}

              {/* REPORTING TIME */}
              {/* <div className="absolute top-[545px] left-[500px]">
                {exam.reportingTime}
              </div> */}

              {/* CENTER ADDRESS */}
              {/* <div className="absolute top-[585px] left-[390px] w-[300px] text-[11px]">
                {franchise?.address || ""}
                <br />
                {franchise?.city || ""}, {franchise?.state || ""}
              </div> */}

              {/* STUDENT SIGNATURE */}
              {/* {signatureUrl ? (
                <img
                  src={signatureUrl}
                  className="absolute bottom-[210px] left-[490px] w-[140px] h-[60px] object-contain border"
                />
              ) : (
                <div className="absolute bottom-[200px] left-[500px] text-red-500">
                  No Signature
                </div>
              )} */}

              {/* FRANCHISE SIGNATURE */}
              {/* {franchiseSign && (
                <img
                  src={franchiseSign}
                  className="absolute bottom-[280px] right-[500px] w-[160px] h-[60px] object-contain"
                />
              )} */}

              {/* EXTRA SIGNATURE */}
              {/* {franchiseSign && (
                 <div className="absolute bottom-[190px] left-[160px] w-[200px] h-[60px] overflow-hidden rounded-full border-4 border-white flex items-center justify-center shadow-md">
                <img
                  src={franchiseSign} className="w-full h-full object-cover "
                  
                />
              </div>
              )} */}

              {/* FRANCHISE OWNER NAME */}
              {/* <div className="absolute bottom-[100px] right-[95px] text-sm font-semibold text-center">
                {franchise?.name || ""}
              </div> */}

              {/* FRANCHISE EMAIL */}
              {/* <div className="absolute bottom-[70px] w-full text-center text-sm">
                Email: {franchise?.email || ""}
              </div> */}

              {/* FRANCHISE ADDRESS */}
              {/* <div className="absolute bottom-[90px] w-full text-center text-sm">
                {franchise?.address || ""}, {franchise?.city || ""}, {franchise?.state || ""}
              </div> */}

            </div>

          );

        })}

      </div>

    </div>

  );

}