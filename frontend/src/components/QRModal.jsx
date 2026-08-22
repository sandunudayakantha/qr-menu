import React, { useRef } from 'react';
import Modal from './Modal';
import QRCode from 'qrcode';
import { ArrowDownTrayIcon, PrinterIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

const QRModal = ({ isOpen, onClose, qrCode, logoUrl, brandName }) => {
  const qrRef = useRef(null);

  if (!qrCode) return null;

  const clientUrl = window.location.origin;
  const targetUrl = `${clientUrl}/q/${qrCode.token}`;

  const downloadPNG = () => {
    try {
      const qrCanvas = qrRef.current?.querySelector('canvas');
      if (!qrCanvas) return;
      const dataUrl = qrCanvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `QR_${qrCode.token}_${qrCode.tableName || 'menu'}.png`;
      link.click();
      toast.success('PNG QR code with embedded logo downloaded!');
    } catch (err) {
      toast.error('Failed to download QR code.');
    }
  };

  const downloadSVG = async () => {
    try {
      const svgString = await QRCode.toString(targetUrl, {
        type: 'svg',
        width: 600,
        margin: 2,
        errorCorrectionLevel: 'H'
      });
      const blob = new Blob([svgString], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `QR_${qrCode.token}_${qrCode.tableName || 'menu'}.svg`;
      link.click();
      toast.success('SVG QR code downloaded!');
    } catch (err) {
      toast.error('Failed to download SVG.');
    }
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    const qrCanvas = qrRef.current?.querySelector('canvas');
    const dataUrl = qrCanvas ? qrCanvas.toDataURL('image/png') : '';

    printWindow.document.write(`
      <html>
        <head>
          <title>Print QR Code - ${qrCode.tableName || 'Menu Table'}</title>
          <style>
            body { font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; text-align: center; }
            .card { border: 2px solid #000; padding: 40px; border-radius: 20px; width: 320px; }
            h2 { margin-bottom: 5px; font-size: 24px; }
            p { font-size: 16px; color: #555; margin-top: 0; }
            img { width: 250px; height: 250px; }
            .tag { margin-top: 15px; font-weight: bold; background: #eee; padding: 6px 12px; border-radius: 8px; font-size: 14px; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>Scan for Digital Menu</h2>
            <p>${qrCode.branch?.name || brandName || 'Restaurant Branch'}</p>
            <img src="${dataUrl}" />
            <div class="tag">${qrCode.tableName || 'Scan & Order'}</div>
          </div>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="QR Code Details & Branded Export">
      <div className="flex flex-col items-center space-y-6">
        {/* QR Code Canvas with Embedded Logo */}
        <div ref={qrRef} className="p-5 bg-white rounded-2xl shadow-inner border border-slate-200 flex items-center justify-center">
          <QRCodeCanvas url={targetUrl} logoUrl={logoUrl || qrCode.branch?.logo} brandName={brandName || qrCode.branch?.name} />
        </div>

        {/* QR Meta */}
        <div className="text-center space-y-1">
          <h4 className="font-bold text-lg text-slate-900 dark:text-white">
            {qrCode.tableName || 'General QR Code'}
          </h4>
          <p className="text-sm text-slate-500">
            Menu: <span className="font-semibold text-emerald-600 dark:text-emerald-400">{qrCode.menu?.name}</span>
          </p>
          <p className="text-xs text-slate-400 break-all bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg">
            {targetUrl}
          </p>
        </div>

        {/* Export Action Buttons */}
        <div className="grid grid-cols-3 gap-3 w-full">
          <button
            onClick={downloadPNG}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <ArrowDownTrayIcon className="w-4 h-4 text-emerald-500" />
            PNG
          </button>
          <button
            onClick={downloadSVG}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <ArrowDownTrayIcon className="w-4 h-4 text-indigo-500" />
            SVG
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-700 transition"
          >
            <PrinterIcon className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>
    </Modal>
  );
};

// Internal canvas renderer with centered logo/text badge and Error Correction Level H
const QRCodeCanvas = ({ url, logoUrl, brandName }) => {
  const canvasRef = useRef(null);

  React.useEffect(() => {
    let isMounted = true;

    const renderQR = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      // 1. Draw base QR code matrix with High Error Correction Level 'H'
      await QRCode.toCanvas(canvas, url, {
        width: 250,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: {
          dark: '#0f172a',
          light: '#ffffff'
        }
      });

      if (!isMounted) return;

      const ctx = canvas.getContext('2d');
      const center = canvas.width / 2;
      const logoSize = Math.floor(canvas.width * 0.22); // 22% of QR width (~55px)
      const radius = logoSize / 2;

      // 2. Clear circular area in center with solid white border shield
      ctx.save();
      ctx.beginPath();
      ctx.arc(center, center, radius + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      if (logoUrl) {
        // 3. Draw circular image logo inside shield
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = logoUrl;
        img.onload = () => {
          if (!isMounted) return;
          ctx.save();
          ctx.beginPath();
          ctx.arc(center, center, radius, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, center - radius, center - radius, logoSize, logoSize);
          ctx.restore();
        };
        img.onerror = () => {
          // Fallback to text initial badge if image fails to load
          drawTextBadge(ctx, center, radius, brandName);
        };
      } else {
        // 4. Draw brand initial text badge
        drawTextBadge(ctx, center, radius, brandName);
      }
      ctx.restore();
    };

    const drawTextBadge = (ctx, center, radius, name) => {
      const initial = (name || 'R').charAt(0).toUpperCase();
      ctx.save();
      ctx.beginPath();
      ctx.arc(center, center, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#059669'; // Emerald brand color
      ctx.fill();

      ctx.font = '900 22px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initial, center, center + 1);
      ctx.restore();
    };

    renderQR();

    return () => {
      isMounted = false;
    };
  }, [url, logoUrl, brandName]);

  return <canvas ref={canvasRef} className="rounded-xl shadow-sm" />;
};

export default QRModal;
