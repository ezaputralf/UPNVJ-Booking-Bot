// admin.js

// === Utility Functions ===
const formatFullDate = (dateStr) => {
  const tanggal = new Date(dateStr);
  return tanggal.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
};
const formatDate = (dateStr) => new Date(dateStr).toLocaleDateString("id-ID");
const formatTime = (dateStr) =>
  new Date(dateStr).toLocaleTimeString("id-ID", { hour: '2-digit', minute: '2-digit' });

// === Data Fetching and Population Functions ===
// --- Riwayat Loans ---
// Fetch utama Riwayat
const fetchRiwayatLoans = async () => {
  try {
    const res = await fetch('/peminjaman');
    const result = await res.json();

    if (!result.success) {
      console.error("Response error:", result.error);
      alert("Gagal memuat riwayat peminjaman.");
      return;
    }

    allLoansData = result.data;

    if (!isFilterActive) {
      populateRiwayatLoans(allLoansData);
      resetDataTable("#riwayatLoansTable");
    }

    // ✅ Hitung jumlah status
    const pendingCount = allLoansData.filter(l => l.status === 'PENDING').length;
    const waitingCount = allLoansData.filter(l => l.status === 'WAITING').length;

    // ✅ Ambil <li class="nav-item"> dari tab Peminjaman
    const navItem = document.querySelector('#riwayatLoans-tab')?.parentElement;

    if (!navItem) return;

    // 🔁 Hapus badge lama
    navItem.querySelectorAll('.status-badge').forEach(b => b.remove());

    // 🔧 Buat & tempelkan badge baru
    if (pendingCount > 0) {
      const badgePending = document.createElement('span');
      badgePending.className = 'badge bg-danger status-badge';
      badgePending.innerText = pendingCount;
      navItem.appendChild(badgePending);
    }

    if (waitingCount > 0) {
      const badgeWaiting = document.createElement('span');
      badgeWaiting.className = 'badge bg-info text-dark status-badge';
      badgeWaiting.innerText = waitingCount;
      navItem.appendChild(badgeWaiting);
    }

  } catch (error) {
    console.error("Error fetching loan history:", error);
    alert("Gagal memuat riwayat peminjaman.");
  }
};

let allLoansData = [];
let isFilterActive = localStorage.getItem("filterStatus") === "active";

$("#applyFilter").on("click", () => {
  const start = $("#filterStart").val();
  const end = $("#filterEnd").val();
  const status = $("#filterStatus").val();

  isFilterActive = !!(start || end || status);
  localStorage.setItem("filterStatus", isFilterActive ? "active" : "inactive");

  const filtered = allLoansData.filter(loan => {
    const tanggal = new Date(loan.tgl_pinjam);
    const mulai = start ? new Date(start) : null;
    const sampai = end ? new Date(end) : null;

    const statusMatch = !status || loan.status === status;
    const dateMatch = (!mulai || tanggal >= mulai) && (!sampai || tanggal <= sampai);

    return statusMatch && dateMatch;
  });

  populateRiwayatLoans(filtered);
  resetDataTable("#riwayatLoansTable");
});

// Fungsi DataTable yang aman
function resetDataTable(selector) {
  if ($.fn.DataTable.isDataTable(selector)) {
    $(selector).DataTable().destroy();
  }
  $(selector).DataTable({
    order: [[0, 'desc']], // default: ID terbaru di atas
    language: {
      url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/id.json'
    }
  });
}

const populateRiwayatLoans = (loans) => {
  const tbody = $("#riwayatLoansBody");
  tbody.empty();

  const statusBadge = {
    'PENDING': '<span class="badge bg-warning text-dark">Pending</span>',
    'APPROVED': '<span class="badge bg-success">Disetujui</span>',
    'WAITING': '<span class="badge bg-info text-dark">Waiting</span>',
    'DITOLAK': '<span class="badge bg-secondary">Ditolak</span>',
    'DIBATALKAN': '<span class="badge bg-danger">Dibatalkan</span>',
    'SELESAI': '<span class="badge bg-primary">Selesai</span>'
  };  

  loans.sort((a, b) => new Date(b.tgl_pengajuan) - new Date(a.tgl_pengajuan));

  loans.forEach(loan => {
    const tanggal = formatFullDate(loan.tgl_pinjam);
    const jamMulai = formatTime(loan.jam_mulai);
    const jamSelesai = formatTime(loan.jam_selesai);

    const effectiveStatus = loan.status_akhir || loan.status;

    const dokKAK = loan.dokumen?.find(doc => doc.jenis === "KAK");
    const hasDisposisi = loan.dokumen?.some(doc => doc.jenis === "DISPOSISI");

    const isKAKValid = dokKAK?.status_dokumen === 'VALID';
    const isKAKRevisi = dokKAK?.status_dokumen === 'REVISI';

    const isStatusValid = loan.status !== 'WAITING';
    const badgeKAK = dokKAK && isStatusValid
      ? `<span class="badge ${isKAKRevisi ? 'bg-danger' : isKAKValid ? 'bg-success' : 'bg-secondary'}">
          KAK ${isKAKRevisi ? '✏️' : isKAKValid ? '✅' : '❎'}
        </span>`
      : '<span class="badge bg-secondary">KAK ❎</span>';

    const badge = [
      badgeKAK,
      hasDisposisi ? '<span class="badge bg-success">Disposisi</span>' : ''
    ].join(' ');

    let aksiHTML = `<button class="btn btn-info btn-sm" onclick="viewLoanDetail(${loan.peminjaman_id})">Detail</button>`;

    if (dokKAK && dokKAK.status_dokumen === "VALID") {
      aksiHTML = `
        <button class="btn btn-warning btn-sm" onclick="revisiKAK(${dokKAK.id})">Revisi KAK</button>
        ${aksiHTML}
      `;
    }    

    if (effectiveStatus === 'PENDING') {
      aksiHTML = `
        <button class="btn btn-success btn-sm" onclick="approveLoan(${loan.peminjaman_id})">Approve</button>
        <button class="btn btn-danger btn-sm" onclick="rejectLoan(${loan.peminjaman_id})">Reject</button>
        ${aksiHTML}
      `;
    } else if (effectiveStatus === 'APPROVED') {
      aksiHTML = `
        <button class="btn btn-warning btn-sm" onclick="cancelActiveLoan(${loan.peminjaman_id})">Cancel</button>
        ${aksiHTML}
      `;
    }

    const row = `
      <tr>
        <td>${loan.peminjaman_id}</td>
        <td>${loan.user?.nama || '-'}</td>
        <td>${loan.sarpras?.nama_sarpras || '-'}</td>
        <td>${tanggal}</td>
        <td>${jamMulai} - ${jamSelesai}</td>
        <td>${statusBadge[effectiveStatus] || effectiveStatus}</td>
        <td>${badge}</td>
        <td><div class="tombol-aksi">${aksiHTML}</div></td>
      </tr>
    `;

    tbody.append(row);
  });
};

// --- Pending Loans ---
const fetchPendingLoans = async () => {
  try {
    const res = await fetch('/peminjaman');
    const result = await res.json();
    const pendingLoans = result.data.filter(loan => loan.status === 'PENDING');
    populatePendingLoans(pendingLoans);
  } catch (error) {
    console.error("Error fetching pending loans:", error);
    alert("Error fetching pending loans.");
  }
};

const populatePendingLoans = (loans) => {
  const tbody = $("#pendingLoansBody");
  tbody.empty();
  loans.forEach(loan => {
    const row = `
      <tr>
        <td>${loan.peminjaman_id}</td>
        <td>${loan.user ? loan.user.nama : '-'}</td>
        <td>${loan.sarpras ? loan.sarpras.nama_sarpras : '-'}</td>
        <td>${formatDate(loan.tgl_pinjam)}</td>
        <td>${formatTime(loan.jam_mulai)} - ${formatTime(loan.jam_selesai)}</td>
        <td>
          <button class="btn btn-success btn-sm" onclick="approveLoan(${loan.peminjaman_id})">Approve</button>
          <button class="btn btn-danger btn-sm" onclick="rejectLoan(${loan.peminjaman_id})">Reject</button>
          <button class="btn btn-info btn-sm" onclick="viewLoanDetail(${loan.peminjaman_id})">Detail</button>
        </td>
      </tr>
    `;
    tbody.append(row);
  });
};

// --- Active Loans ---
const fetchActiveLoans = async () => {
  try {
    const res = await fetch('/peminjaman');
    const result = await res.json();
    const activeLoans = result.data.filter(loan => loan.status === 'APPROVED');
    populateActiveLoans(activeLoans);
  } catch (error) {
    console.error("Error fetching active loans:", error);
    alert("Error fetching active loans.");
  }
};

const populateActiveLoans = (loans) => {
  const tbody = $("#activeLoansBody");
  tbody.empty();
  loans.forEach(loan => {
    const row = `
      <tr>
        <td>${loan.peminjaman_id}</td>
        <td>${loan.user ? loan.user.nama : '-'}</td>
        <td>${loan.sarpras ? loan.sarpras.nama_sarpras : '-'}</td>
        <td>${formatDate(loan.tgl_pinjam)}</td>
        <td>${formatTime(loan.jam_mulai)} - ${formatTime(loan.jam_selesai)}</td>
        <td>
          <button class="btn btn-info btn-sm" onclick="viewLoanDetail(${loan.peminjaman_id})">Detail</button>
        </td>
        <td>
          <button class="btn btn-warning btn-sm" onclick="cancelActiveLoan(${loan.peminjaman_id})">Cancel</button>
        </td>
      </tr>
    `;
    tbody.append(row);
  });
};

// --- User Data ---
const fetchUserData = async () => {
  try {
    const res = await fetch('/users');
    const users = await res.json();
    populateUserData(users);
  } catch (error) {
    console.error("Error fetching user data:", error);
    alert("Error fetching user data.");
  }
};

const populateUserData = (users) => {
  const tbody = $("#userDataBody");
  tbody.empty();
  users.forEach(user => {
    const row = `
      <tr>
        <td>${user.user_id}</td>
        <td>${user.nama}</td>
        <td>${user.email || '-'}</td>
        <td>${user.no_hp || '-'}</td>
        <td>${user.jenis_peminjam || '-'}</td>
      </tr>
    `;
    tbody.append(row);
  });
};

// --- Resource Data ---
const fetchResourceData = async () => {
  try {
    const res = await fetch('/sarpras');
    const result = await res.json();
    populateResourceData(result.data);
  } catch (error) {
    console.error("Error fetching resource data:", error);
    alert("Error fetching resource data.");
  }
};

const populateResourceData = (resources) => {
  const tbody = $("#resourceDataBody");
  tbody.empty();
  resources.forEach(item => {
    const row = `
      <tr>
        <td>${item.sarpras_id}</td>
        <td>${item.nama_sarpras}</td>
        <td>${item.deskripsi || '-'}</td>
        <td>${item.kapasitas}</td>
        <td>${item.lokasi || '-'}</td>
        <td>
          <button class="btn btn-sm btn-warning" onclick="editResource(${item.sarpras_id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteResource(${item.sarpras_id})">Delete</button>
        </td>
      </tr>
    `;
    tbody.append(row);
  });
};

// --- Organization Data ---
const fetchOrganizationData = async () => {
  try {
    const res = await fetch('/organisasi');
    const result = await res.json();
    populateOrganizationData(result.data);
  } catch (error) {
    console.error("Error fetching organization data:", error);
    alert("Error fetching organization data.");
  }
};

const populateOrganizationData = (orgs) => {
  const tbody = $("#orgDataBody");
  tbody.empty();
  orgs.forEach(org => {
    const row = `
      <tr>
        <td>${org.organisasi_id}</td>
        <td>${org.nama_organisasi}</td>
        <td>
          <button class="btn btn-sm btn-warning" onclick="editOrganization(${org.organisasi_id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteOrganization(${org.organisasi_id})">Delete</button>
        </td>
      </tr>
    `;
    tbody.append(row);
  });
};

// --- Loan Detail Modal ---
const viewLoanDetail = async (loanId) => {
  try {
    const res = await fetch(`/peminjaman/${loanId}`);
    const result = await res.json();
    if (!result.success) {
      alert("Gagal mengambil detail peminjaman.");
      return;
    }

    const loan = result.data;
    const dokumen = loan.dokumen || [];

    const dokumenKAK = dokumen.find(d => d.jenis === "KAK");
    const dokumenDisposisi = dokumen.find(d => d.jenis === "DISPOSISI");
    const dokumenPembatalan = dokumen.find(d => d.jenis === "PEMBATALAN");

    const content = `
      <ul class="list-group">
        <li class="list-group-item"><strong>ID:</strong> ${loan.peminjaman_id}</li>
        <li class="list-group-item"><strong>Nama Pengguna:</strong> ${loan.user?.nama || '-'}</li>
        <li class="list-group-item"><strong>Tanggal Pengajuan:</strong> ${formatFullDate(loan.tgl_pengajuan)}</li>
        <li class="list-group-item"><strong>Tanggal Peminjaman:</strong> ${formatFullDate(loan.tgl_pinjam)}</li>
        <li class="list-group-item"><strong>Waktu Peminjaman:</strong> ${formatTime(loan.jam_mulai)} - ${formatTime(loan.jam_selesai)}</li>
        <li class="list-group-item"><strong>Asal Organisasi:</strong> ${loan.detail_organisasi || '-'}</li>
        <li class="list-group-item"><strong>KAK:</strong> ${
          dokumenKAK
            ? `<a href="/uploads/kak/${dokumenKAK.file_path}" target="_blank">Lihat File</a> ${
                dokumenKAK.status_dokumen === "REVISI" ? "<span class='text-danger'>(Perlu Revisi)</span>" : ""
              }`
            : "Belum tersedia"
        }</li>
        <li class="list-group-item"><strong>Disposisi:</strong> ${
          dokumenDisposisi
            ? `<a href="/uploads/disposisi/${dokumenDisposisi.file_path}" target="_blank">Lihat File</a>`
            : "Belum tersedia"
        }</li>
        <li class="list-group-item"><strong>Alasan Pembatalan:</strong> ${
          dokumenPembatalan?.file_path || "Tidak ada"
        }</li>
      </ul>
    `;

    $("#loanDetailContent").html(content);
    new bootstrap.Modal(document.getElementById('loanDetailModal')).show();
  } catch (error) {
    console.error("Error fetching loan detail:", error);
    alert("Terjadi kesalahan saat mengambil data.");
  }
};

// --- Loan Approval/Reject & Cancellation Functions ---
const approveLoan = (loanId) => {
  $("#disposisiLoanId").val(loanId);
  $("#disposisiModal").data("peminjaman-id", loanId);
  new bootstrap.Modal(document.getElementById('disposisiModal')).show();
};

const rejectLoan = async (loanId) => {
  const reason = prompt("Masukkan alasan penolakan:");
  if (!reason) return;

  try {
    const res = await fetch(`/peminjaman/${loanId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'DITOLAK', alasan_batal: reason })
    });
    const result = await res.json();

    if (result.success) {
      alert("Peminjaman ditolak.");
      fetchRiwayatLoans();
    } else {
      alert("Gagal menolak: " + result.error);
    }
  } catch (err) {
    console.error("Error rejecting loan:", err);
    alert("Gagal menolak peminjaman.");
  }
};

const cancelActiveLoan = async (loanId) => {
  const reason = prompt("Enter reason for cancellation:");
  if (!reason) return;
  try {
    const res = await fetch(`/peminjaman/cancel/${loanId}`, { 
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alasan: reason })
    });
    const result = await res.json();
    if (result.success) {
      alert("Loan cancelled successfully.");
    } else {
      alert("Cancellation failed: " + result.error);
    }
    fetchRiwayatLoans();
  } catch (err) {
    console.error("Error cancelling loan:", err);
    alert("Failed to cancel loan.");
  }
};

// --- CRUD for Resource & Organization ---
// Resource: Edit, Delete, Add
window.editResource = (resourceId) => {
  fetch(`/sarpras/${resourceId}`)
    .then(r => r.json())
    .then(data => {
      $("#resourceId").val(data.sarpras_id);
      $("#resourceName").val(data.nama_sarpras);
      $("#resourceDesc").val(data.deskripsi);
      $("#resourceCapacity").val(data.kapasitas);
      $("#resourceLocation").val(data.lokasi);
      $("#resourceJenis").val(data.jenis); // setelah set lokasi
      new bootstrap.Modal(document.getElementById("resourceModal")).show();
    });
};

const deleteResource = async (resourceId) => {
  if (!confirm("Are you sure to delete this resource?")) return;
  try {
    const res = await fetch(`/sarpras/${resourceId}`, { method: 'DELETE' });
    const result = await res.json();
    alert(result.message || "Resource deleted successfully.");
    fetchResourceData();
  } catch (err) {
    console.error("Error deleting resource:", err);
    alert("Failed to delete resource.");
  }
};
window.deleteResource = deleteResource;

// Organization: Edit, Delete, Add
window.editOrganization = (orgId) => {
  fetch(`/organisasi/${orgId}`)
    .then(r => r.json())
    .then(data => {
      $("#orgId").val(data.organisasi_id);
      $("#orgName").val(data.nama_organisasi);
      new bootstrap.Modal(document.getElementById("orgModal")).show();
    });
};

const deleteOrganization = async (orgId) => {
  if (!confirm("Are you sure to delete this organization?")) return;
  try {
    const res = await fetch(`/organisasi/${orgId}`, { method: 'DELETE' });
    const result = await res.json();
    alert(result.message || "Organization deleted successfully.");
    fetchOrganizationData();
  } catch (err) {
    console.error("Error deleting organization:", err);
    alert("Failed to delete organization.");
  }
};
window.deleteOrganization = deleteOrganization;

window.editAlat = async (id) => {
  try {
    const res = await fetch(`/alat/${id}`);
    const alat = await res.json();
    document.getElementById("alatId").value = alat.id;
    document.getElementById("namaAlat").value = alat.nama_alat;
    document.getElementById("stokTotal").value = alat.stok_total;
    new bootstrap.Modal(document.getElementById("alatModal")).show();
  } catch (err) {
    alert("Gagal memuat data alat.");
  }
};

window.deleteAlat = async (id) => {
  if (!confirm("Yakin hapus alat ini?")) return;
  try {
    const res = await fetch(`/alat/${id}`, { method: 'DELETE' });
    const result = await res.json();
    alert(result.message || "Alat dihapus.");
    fetchAlatData();
  } catch (err) {
    alert("Gagal menghapus alat.");
  }
};

// --- Disposisi Modal Form Handler ---
$("#disposisiForm").on("submit", async function(e) {
  e.preventDefault();
  const formData = new FormData(this);

  const peminjamanId = $("#disposisiLoanId").val(); // ✅ gunakan ini, bukan .data()

  if (!peminjamanId) {
    alert("peminjaman_id tidak ditemukan.");
    return;
  }

  formData.append("peminjaman_id", peminjamanId);

  try {
    const res = await fetch(`/disposisi`, {
      method: "POST",
      body: formData
    });
    const result = await res.json();
    if (result.success) {
      alert("Disposisi berhasil diupload.");
      fetchRiwayatLoans();
      bootstrap.Modal.getInstance(document.getElementById("disposisiModal")).hide();
    } else {
      alert("Gagal upload disposisi: " + result.error);
    }
  } catch (error) {
    console.error("Error uploading disposition:", error);
    alert("Terjadi kesalahan saat upload.");
  }
});

// --- Resource & Organization Form Handlers ---
$("#resourceForm").on("submit", async function(e) {
  e.preventDefault();
  const id = $("#resourceId").val();
  const payload = {
    nama_sarpras: $("#resourceName").val(),
    deskripsi: $("#resourceDesc").val(),
    kapasitas: Number($("#resourceCapacity").val()),
    lokasi: $("#resourceLocation").val(),
    photo_urls: [],
    jenis: $("#resourceJenis").val() // ✅ tambahkan ini!
  };

  try {
    const method = id ? "PUT" : "POST";
    const url = id ? `/sarpras/${id}` : "/sarpras";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
      alert(id ? "Resource updated" : "Resource created");
      $("#resourceModal").modal("hide");
      fetchResourceData();
    } else {
      alert(`Error: ${data.error || JSON.stringify(data)}`);
    }
  } catch (err) {
    console.error("Error saving resource:", err);
    alert("Failed to save resource");
  }
});

$("#orgForm").on("submit", async function(e) {
  e.preventDefault();
  const id = $("#orgId").val();
  const payload = { nama_organisasi: $("#orgName").val() };
  try {
    const method = id ? "PUT" : "POST";
    const url = id ? `/organisasi/${id}` : "/organisasi";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
      alert(id ? "Organization updated" : "Organization created");
      $("#orgModal").modal("hide");
      fetchOrganizationData();
    } else {
      alert(`Error: ${data.error || JSON.stringify(data)}`);
    }
  } catch (err) {
    console.error("Error saving organization:", err);
    alert("Failed to save organization");
  }
});

// --- Event Listeners for "Add" Buttons ---
$("#btnAddResource").click(() => {
  $("#resourceForm")[0].reset();
  $("#resourceId").val("");
  new bootstrap.Modal(document.getElementById("resourceModal")).show();
});
$("#btnAddOrg").click(() => {
  $("#orgForm")[0].reset();
  $("#orgId").val("");
  new bootstrap.Modal(document.getElementById("orgModal")).show();
});
const btnAddAlat = document.getElementById("btnAddAlat");
btnAddAlat.addEventListener("click", () => {
  alatForm.reset();
  document.getElementById("alatId").value = "";
  new bootstrap.Modal(document.getElementById("alatModal")).show();
});

const alatForm = document.getElementById("alatForm");
alatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("alatId").value;
  const payload = {
    nama_alat: document.getElementById("namaAlat").value,
    stok_total: Number(document.getElementById("stokTotal").value)
  };
  try {
    const res = await fetch(id ? `/alat/${id}` : "/alat", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
      alert(id ? "Alat diperbarui" : "Alat ditambahkan");
      bootstrap.Modal.getInstance(document.getElementById("alatModal")).hide();
      fetchAlatData();
    } else {
      alert(`Error: ${data.error || JSON.stringify(data)}`);
    }
  } catch (err) {
    alert("Gagal menyimpan data alat.");
  }
});

// --- Global Refresh Function ---
const fetchAllData = () => {
  fetchRiwayatLoans();
  fetchUserData();
  fetchResourceData();
  fetchAlatData();
  fetchOrganizationData();
};

// Fungsi untuk menginisialisasi ulang DataTables dengan fitur search & ordering aktif
function initDataTables() {
  if ($.fn.DataTable.isDataTable('#riwayatLoansTable')) {
    $('#riwayatLoansTable').DataTable().destroy();
  }
  $("#riwayatLoansTable").DataTable();  

  if ($.fn.DataTable.isDataTable('#userDataTable')) {
    $('#userDataTable').DataTable().destroy();
  }
  if ($.fn.DataTable.isDataTable('#resourceDataTable')) {
    $('#resourceDataTable').DataTable().destroy();
  }
  if ($.fn.DataTable.isDataTable('#orgDataTable')) {
    $('#orgDataTable').DataTable().destroy();
  }

  $("#userDataTable").DataTable();
  $("#resourceDataTable").DataTable();
  $("#orgDataTable").DataTable();
}

// Tombol refresh manual
document.getElementById("refreshBtn").addEventListener("click", () => {
  isFilterActive = false;
  localStorage.setItem("filterStatus", "inactive");
  fetchRiwayatLoans();
});

window.revisiKAK = async (dokId) => {
  const alasan = prompt("Masukkan alasan revisi dokumen:");
  if (!alasan) return;

  try {
    const res = await fetch(`/kak/revisi/${dokId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alasan })
    });

    const result = await res.json();
    if (result.success) {
      alert("Dokumen KAK berhasil ditandai sebagai revisi.");
      fetchRiwayatLoans();
    } else {
      alert("Gagal menandai revisi: " + result.error);
    }
  } catch (error) {
    console.error("Error revisi dokumen:", error);
    alert("Terjadi kesalahan saat menandai revisi.");
  }
};

const fetchAlatData = async () => {
  try {
    const res = await fetch('/alat');
    const result = await res.json();
    populateAlatData(result.data);
  } catch (err) {
    console.error("Error fetching alat:", err);
    alert("Gagal mengambil data alat.");
  }
};

const populateAlatData = (alatList) => {
  const tbody = document.getElementById("alatDataBody");
  tbody.innerHTML = "";
  alatList.forEach(a => {
    const row = `
      <tr>
        <td>${a.id}</td>
        <td>${a.nama_alat}</td>
        <td>${a.stok_total}</td>
        <td>${a.stok_tersedia}</td>
        <td>
          <button class="btn btn-sm btn-warning" onclick="editAlat(${a.id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteAlat(${a.id})">Delete</button>
        </td>
      </tr>
    `;
    tbody.insertAdjacentHTML("beforeend", row);
  });
};

$(document).ready(function() {
  fetchAllData();
  setTimeout(initDataTables, 1500);

  // Auto-refresh setiap 30 detik jika tidak ada filter
setInterval(() => {
  if (!isFilterActive) {
    fetchRiwayatLoans();
  }
}, 30000);
  
  // Saat tab berubah, pastikan DataTables menyesuaikan kolom
  $('a[data-bs-toggle="tab"]').on('shown.bs.tab', function (e) {
    const targetTab = $(e.target).attr("href");
    if (targetTab === '#riwayatLoansTab') {
      fetchRiwayatLoans();
      setTimeout(() => {
        if ($.fn.DataTable.isDataTable('#riwayatLoansTable')) {
          $('#riwayatLoansTable').DataTable().destroy();
        }
        $('#riwayatLoansTable').DataTable();
      }, 300);
    }
  });  
});

// Global expose untuk inline handlers
window.approveLoan = approveLoan;
window.rejectLoan = rejectLoan;
window.viewLoanDetail = viewLoanDetail;
window.cancelActiveLoan = cancelActiveLoan;
window.deleteResource = deleteResource;
window.editOrganization = window.editOrganization;
window.deleteOrganization = deleteOrganization;