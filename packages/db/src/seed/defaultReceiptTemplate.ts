export const defaultReceiptTemplateVersionMarker = "receipt-template-alghadab-v17-casting-elements";

export const defaultReceiptHtml = `
<div class="receipt-container ${defaultReceiptTemplateVersionMarker}">
  <!-- Three Column Header Grid -->
  <div class="receipt-header-grid">
    <!-- Right Column (Arabic Info) -->
    <div class="header-col header-right">
      <div class="company-ar-title">{{company_name_ar}}</div>
      <div class="company-ar-sub">بيتون مجبول - مواد بناء</div>
      <div class="company-ar-desc">{{company_address}}</div>
      <div class="company-ar-phone">هاتف :      {{company_phone}}</div>
      <div class="company-ar-mobile">موبايل :    {{company_mobile}}</div>
    </div>
    
    <!-- Middle Column (Logo & Titles) -->
    <div class="header-col header-middle">
      <div class="logo-wrapper">
        <img class="logo-image" src="{{company_logo}}" alt="الشعار" style="height: {{logo_height}}mm; max-height: {{logo_height}}mm;" onerror="this.style.display='none'" />
      </div>
      <h1 class="delivery-title-ar">إيصال إستلام خرسانة جاهزة</h1>
      <h2 class="delivery-title-en">ready mix delivery note</h2>
    </div>

    <!-- Left Column (English Info) -->
    <div class="header-col header-left">
      <div class="company-en-title">{{company_name_en}}</div>
      <div class="company-en-sub">Ready Concrete - Building Materials</div>
      <div class="company-en-desc">{{company_address}}</div>
      <div class="company-en-phone">Phone :  {{company_phone}}</div>
      <div class="company-en-mobile">Mobile : {{company_mobile}}</div>
    </div>
  </div>

  <!-- Details Section -->
  <div class="details-section">
    <!-- Right details column -->
    <div class="details-col details-right">
      <div class="detail-row">
        <span class="detail-label">التاريخ :</span>
        <span class="detail-value">{{ticket_date}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">اسم الزبون :</span>
        <span class="detail-value">{{customer_name}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">المشروع :</span>
        <span class="detail-value">{{project_name}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">الموقع :</span>
        <span class="detail-value">{{address}}</span>
      </div>
    </div>

    <!-- Left details column -->
    <div class="details-col details-left">
      <div class="detail-row">
        <span class="detail-label">رقم الإيصال :</span>
        <span class="detail-value">({{ticket_no}})</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">عنصر الصب :</span>
        <span class="detail-value">{{cast_element}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">نوع الصب :</span>
        <span class="detail-value">{{pump_type}}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">المقاومة المطلوبة :</span>
        <span class="detail-value">{{concrete_grade}}</span>
      </div>
    </div>
  </div>

  <!-- Main Data Table -->
  <table class="receipt-data-table">
    <thead>
      <tr>
        <th style="width: 22%;">اسم السائق</th>
        <th style="width: 12%;">رقم السيارة</th>
        <th style="width: 12%;">اسم الخلطة</th>
        <th style="width: 10%;">عيار الخلطة</th>
        <th style="width: 12%;">الكمية المطلوبة</th>
        <th style="width: 12%;">الكمية المحملة / م3</th>
        <th style="width: 14%;">الكمية التراكمية / م3</th>
        <th style="width: 10%;">زمن المغادرة</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>{{driver_name}}</td>
        <td>{{vehicle_no}}</td>
        <td></td>
        <td>{{concrete_grade}}</td>
        <td>{{requested_quantity}}</td>
        <td>{{delivered_quantity}}</td>
        <td>{{cumulative_quantity}}</td>
        <td>{{departure_time}}</td>
      </tr>
    </tbody>
  </table>

  <!-- Warning Notice -->
  <div class="notice-container">
    <div class="notice-title">تنبيه</div>
    <p class="notice-body">
      لا يحق للسائق أو الزبون إضافة أي كمية ماء أو مواد أخرى، إن أي كمية ماء أو مواد أخرى قد تضاف إلى البيتون المسلم إلى الورشة يعفي الشركة من أي مسؤولية حيال نوعية البيتون المسلم وصلابته.
    </p>
  </div>

  <hr class="separator-line" />

  <!-- Signatures Footer -->
  <div class="signatures-section">
    <div class="signature-col text-right">
      <span class="signature-label">مدير الإنتاج</span>
    </div>
    <div class="signature-col text-left">
      <span class="signature-label">المستلم</span>
    </div>
  </div>
  
  <!-- Small Metadata Footer -->
  <div class="print-meta-footer">
    طبع بواسطة: {{printed_by}} | عدد مرات الطباعة: {{print_count}} | {{reprint_label}}
  </div>
</div>
`;

export const defaultReceiptCss = `
@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');

@page {
  size: A4 portrait;
  margin: 0;
}

body {
  margin: 0;
  padding: 0;
  direction: rtl;
  font-family: 'Cairo', "Segoe UI", "Tahoma", "Arial", sans-serif;
  color: #000;
  background: #fff;
  font-size: 11px;
  line-height: 1.35;
}

.receipt-container {
  width: 210mm;
  height: 148mm;
  padding: 4mm 6mm;
  box-sizing: border-box;
  overflow: hidden;
}

/* Three Column Header Grid */
.receipt-header-grid {
  display: grid;
  grid-template-columns: 1.25fr 1fr 1.25fr;
  align-items: flex-start;
  padding-bottom: 2mm;
  margin-bottom: 1.5mm;
  gap: 2mm;
}

.header-col {
  display: flex;
  flex-direction: column;
}

.header-left {
  text-align: left;
  font-size: 9.5px;
  line-height: 1.35;
}

.company-en-title {
  font-weight: bold;
  font-size: 13.5px;
  margin-bottom: 0.5mm;
}

.company-en-sub {
  font-weight: bold;
  font-size: 10px;
  margin-bottom: 0.5mm;
}

.company-en-desc, .company-en-phone, .company-en-mobile {
  font-size: 9.5px;
}

.header-right {
  text-align: right;
  font-size: 9.5px;
  line-height: 1.35;
}

.company-ar-title {
  font-weight: bold;
  font-size: 13.5px;
  margin-bottom: 0.5mm;
}

.company-ar-sub {
  font-weight: bold;
  font-size: 10px;
  margin-bottom: 0.5mm;
}

.company-ar-desc, .company-ar-phone, .company-ar-mobile {
  font-size: 9.5px;
}

.header-middle {
  text-align: center;
  align-items: center;
  justify-content: center;
}

.logo-wrapper {
  margin-bottom: 1mm;
  display: flex;
  justify-content: center;
  align-items: center;
}

.logo-image {
  height: 12mm;
  max-width: 30mm;
  object-fit: contain;
}

.delivery-title-ar {
  margin: 0;
  font-size: 15px;
  font-weight: bold;
  color: #000;
  white-space: nowrap;
}

.delivery-title-en {
  margin: 1px 0 0 0;
  font-size: 9.5px;
  font-weight: bold;
  color: #000;
  white-space: nowrap;
}

/* Details Section (Clean, Borderless, Exactly like PDF) */
.details-section {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 1mm 5mm;
  margin-bottom: 2.5mm;
  padding: 1mm 1mm;
}

.details-col {
  display: flex;
  flex-direction: column;
  gap: 1.2mm;
}

.detail-row {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  font-size: 11.5px;
}

.detail-label {
  font-weight: bold;
  color: #000;
  width: 25mm;
  flex-shrink: 0;
}

.detail-value {
  color: #000;
  font-weight: bold;
  flex-grow: 1;
}

/* Data Table Styling (Heavy solid black borders like PDF) */
.receipt-data-table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 3mm;
  font-size: 10.5px;
}

.receipt-data-table th, 
.receipt-data-table td {
  border: 1px solid #000;
  padding: 2.5mm 1.5mm;
  text-align: center;
}

.receipt-data-table th {
  background: #fff;
  font-weight: bold;
  font-size: 10.5px;
}

.receipt-data-table td {
  font-weight: bold;
  font-size: 10.5px;
}

/* Notice Warning Box (No box outline, bold text, separator rule below it) */
.notice-container {
  margin-bottom: 2mm;
  padding: 0;
}

.notice-title {
  font-weight: bold;
  font-size: 12.5px;
  text-decoration: underline;
  margin-bottom: 1.5mm;
  text-align: right;
}

.notice-body {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.45;
  color: #000;
  text-align: justify;
  font-weight: 500;
}

.separator-line {
  border: 0;
  border-top: 3.5px solid #000;
  margin: 2.5mm 0 3.5mm 0;
}

/* Signatures Section (Tighter and clean spacing) */
.signatures-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 8mm;
  margin-bottom: 1mm;
  margin-top: 1mm;
}

.signature-col {
  width: 40%;
}

.signature-label {
  font-weight: bold;
  font-size: 13.5px;
}

.text-right {
  text-align: right;
}

.text-left {
  text-align: left;
}

/* Print Metadata Footer (Subtle, Muted at the bottom edge) */
.print-meta-footer {
  font-size: 7.5px;
  color: #888;
  text-align: center;
  margin-top: 3mm;
}
`;

