const m = await import('file:///home/joaquim_ataides/projetos/Promo_Gifts_V4/node_modules/jspdf/dist/jspdf.node.min.js');
console.log('keys', Object.keys(m), 'typeof default', typeof m.default, 'typeof jsPDF', typeof m.jsPDF);
