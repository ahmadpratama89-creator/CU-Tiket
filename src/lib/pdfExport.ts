import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { MaskedTicket } from '../types/ticket.ts';

function statusLabelText(status: MaskedTicket['status']): string {
  if (status === 'ACTIVE') return 'AKTIF / TERVERIFIKASI';
  if (status === 'USED') return 'SUDAH DIGUNAKAN / CHECK-IN';
  return 'DIBATALKAN';
}

async function renderTicketPage(doc: jsPDF, ticket: MaskedTicket): Promise<void> {
  // Outer card frame matching the PDF reference proportions on A4 (210 x 297 mm)
  const cardX = 20;
  const cardY = 18;
  const cardW = 170;
  const cardH = 198;
  const radius = 5;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(cardX, cardY, cardW, cardH, radius, radius, 'FD');

  // Top Royal Blue Header Band (#2E439A)
  doc.setFillColor(46, 67, 154);
  doc.roundedRect(cardX, cardY, cardW, 24, radius, radius, 'F');
  doc.rect(cardX, cardY + 14, cardW, 10, 'F');

  // White logo square inside header
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(cardX + 7, cardY + 5.5, 13, 13, 2.5, 2.5, 'F');
  doc.setTextColor(46, 67, 154);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('Fun', cardX + 13.5, cardY + 11.2, { align: 'center' });
  doc.text('Walk', cardX + 13.5, cardY + 14.3, { align: 'center' });

  // Header title & subtitle
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('FUN WALK OFFICIAL E-TICKET', cardX + 24, cardY + 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(219, 234, 254);
  doc.text('Bukti Kepesertaan / Tiket Masuk Resmi', cardX + 24, cardY + 16.5);

  // Right badge: TIKET X / Y
  const badgeText = `TIKET ${ticket.ticketIndex} / ${ticket.ticketTotal}`;
  doc.setFillColor(74, 96, 184);
  doc.roundedRect(cardX + cardW - 35, cardY + 7.5, 28, 9, 4.5, 4.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(badgeText, cardX + cardW - 21, cardY + 13.2, { align: 'center' });

  // Category Pill
  const catText = ticket.category.toUpperCase();
  const catWidth = Math.min(72, Math.max(34, catText.length * 2.1 + 10));
  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(199, 210, 254);
  doc.roundedRect(cardX + 8, cardY + 30, catWidth, 7, 3.5, 3.5, 'FD');
  doc.setTextColor(46, 67, 154);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(catText, cardX + 8 + catWidth / 2, cardY + 34.8, { align: 'center' });

  // Event Name
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(ticket.eventName.toUpperCase(), cardX + 8, cardY + 45.5, {
    maxWidth: cardW - 16,
  });

  // Event details grid
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.text('TANGGAL ACARA', cardX + 8, cardY + 54);
  doc.text('WAKTU', cardX + 86, cardY + 54);
  doc.text('LOKASI', cardX + 8, cardY + 65);

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(ticket.eventDate, cardX + 8, cardY + 59);
  doc.text(ticket.eventTime, cardX + 86, cardY + 59);
  doc.text(ticket.location, cardX + 8, cardY + 70, { maxWidth: cardW - 16 });

  // DATA PEMILIK TIKET Box
  const ownerY = cardY + 77;
  const ownerH = 38;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(cardX + 8, ownerY, cardW - 16, ownerH, 3, 3, 'FD');

  doc.setTextColor(46, 67, 154);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('DATA PEMILIK TIKET', cardX + 13, ownerY + 7);

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7);
  doc.text('NAMA LENGKAP', cardX + 13, ownerY + 14);
  doc.text('NIK / IDENTITAS', cardX + 86, ownerY + 14);
  doc.text('NO. HANDPHONE', cardX + 13, ownerY + 26);
  doc.text('STATUS TIKET', cardX + 86, ownerY + 26);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(ticket.fullName, cardX + 13, ownerY + 19, { maxWidth: 68 });
  doc.setFont('courier', 'bold');
  doc.text(ticket.maskedNik, cardX + 86, ownerY + 19);
  doc.text(ticket.maskedPhone, cardX + 13, ownerY + 31);

  doc.setFont('helvetica', 'bold');
  if (ticket.status === 'ACTIVE') {
    doc.setTextColor(5, 150, 105);
  } else if (ticket.status === 'USED') {
    doc.setTextColor(217, 119, 6);
  } else {
    doc.setTextColor(220, 38, 38);
  }
  doc.text(statusLabelText(ticket.status), cardX + 86, ownerY + 31);

  // Perforated tear line + semicircular edge cutouts
  const perfY = cardY + 125;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  for (let x = cardX + 4; x < cardX + cardW - 4; x += 3.2) {
    doc.line(x, perfY, x + 1.6, perfY);
  }
  doc.setFillColor(255, 255, 255);
  doc.circle(cardX, perfY, 2.8, 'FD');
  doc.circle(cardX + cardW, perfY, 2.8, 'FD');
  doc.setFillColor(255, 255, 255);
  doc.rect(cardX - 4, perfY - 4, 4, 8, 'F');
  doc.rect(cardX + cardW, perfY - 4, 4, 8, 'F');

  const qrDataUrl = await QRCode.toDataURL(ticket.ticketCode, {
    width: 420,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#1E2B6B',
      light: '#FFFFFF',
    },
  });

  const qrBoxSize = 42;
  const qrBoxX = cardX + (cardW - qrBoxSize) / 2;
  const qrBoxY = perfY + 7;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 3, 3, 'FD');
  doc.addImage(qrDataUrl, 'PNG', qrBoxX + 3, qrBoxY + 3, qrBoxSize - 6, qrBoxSize - 6);

  const centerX = qrBoxX + qrBoxSize / 2;
  const centerY = qrBoxY + qrBoxSize / 2;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(centerX - 7, centerY - 2.6, 14, 5.2, 1, 1, 'F');
  doc.setTextColor(30, 43, 107);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.text('Fun Walk', centerX, centerY + 0.9, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.text(ticket.ticketCode, cardX + cardW / 2, qrBoxY + qrBoxSize + 8, { align: 'center' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Diterbitkan: ${ticket.issuedAt}`, cardX + cardW / 2, qrBoxY + qrBoxSize + 13, {
    align: 'center',
  });

  const footY = cardY + cardH - 16;
  doc.setDrawColor(226, 232, 240);
  doc.line(cardX + 8, footY, cardX + cardW - 8, footY);

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.text(
    '• Tunjukkan QR Code E-Ticket ini kepada petugas saat proses check-in / penukaran.',
    cardX + cardW / 2,
    footY + 6,
    { align: 'center' },
  );
  doc.text(
    '• 1 QR Code hanya berlaku untuk 1 kali penggunaan. Jaga kerahasiaan kode tiket Anda.',
    cardX + cardW / 2,
    footY + 10.5,
    { align: 'center' },
  );
}

export async function generateTicketPdf(ticket: MaskedTicket): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  await renderTicketPage(doc, ticket);
  doc.save(`E-Ticket_${ticket.ticketCode}.pdf`);
}

export async function generateBatchTicketsPdf(tickets: MaskedTicket[]): Promise<void> {
  if (tickets.length === 0) return;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  for (let i = 0; i < tickets.length; i++) {
    if (i > 0) doc.addPage();
    await renderTicketPage(doc, tickets[i]);
  }
  doc.save(`E-Ticket_Kolektif_${tickets.length}_Tiket.pdf`);
}
