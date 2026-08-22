import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import Modal from './Modal';
import { FormInput, FormTextarea, FormSelect } from './FormFields';
import toast from 'react-hot-toast';
import {
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  PencilSquareIcon,
  PlusIcon,
  PhotoIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CalculatorIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { StarIcon as StarSolidIcon } from '@heroicons/react/24/solid';

const PriceMatrixView = ({ branchId }) => {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [matrixViewMode, setMatrixViewMode] = useState('COMBINED'); // 'COMBINED' | 'VARIANCE' | 'LKR'
  const [editingCell, setEditingCell] = useState(null); // { productId, productName, menuId, menuName, menuItemId, currentPrice }
  const [editPriceInput, setEditPriceInput] = useState('');

  const [adjustModalMenu, setAdjustModalMenu] = useState(null);
  const [adjustPercentage, setAdjustPercentage] = useState('15');
  const [adjustSourceMode, setAdjustSourceMode] = useState('BASE_MENU'); // 'BASE_MENU' | 'CURRENT_MENU'

  const [fillModalMenu, setFillModalMenu] = useState(null);
  const [fillPercentage, setFillPercentage] = useState('15');
  const [fillOverwrite, setFillOverwrite] = useState(false);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createFormData, setCreateFormData] = useState({
    name: '',
    description: '',
    status: 'ACTIVE',
    isBaseMenu: false
  });

  // Fetch Paginated Price Matrix Data from Server
  const { data: responseData, isLoading } = useQuery({
    queryKey: ['priceMatrix', branchId, currentPage, selectedCategory, searchTerm],
    queryFn: async () => {
      const res = await api.get('/menus/price-matrix', {
        params: {
          branchId,
          page: currentPage,
          limit: pageSize,
          search: searchTerm,
          categoryId: selectedCategory
        }
      });
      return res;
    },
    enabled: !!branchId
  });

  const matrixPayload = responseData?.data || responseData || {};
  const meta = responseData?.meta || { total: 0, page: 1, limit: pageSize, totalPages: 1 };

  const { menus = [], products = [], categories = [], matrix = {} } = matrixPayload;

  // Create New Menu Mutation
  const createMenuMutation = useMutation({
    mutationFn: (data) => api.post('/menus', { ...data, branchId }),
    onSuccess: () => {
      toast.success('New menu created!');
      queryClient.invalidateQueries(['priceMatrix']);
      queryClient.invalidateQueries(['ownerMenus']);
      setCreateModalOpen(false);
      setCreateFormData({ name: '', description: '', status: 'ACTIVE', isBaseMenu: false });
    },
    onError: (err) => toast.error(err.message || 'Failed to create menu.')
  });

  // Add/Update Menu Item Price Mutation
  const updatePriceMutation = useMutation({
    mutationFn: async ({ menuItemId, menuId, productId, price }) => {
      if (menuItemId) {
        return api.put(`/menu-items/${menuItemId}`, { price });
      } else {
        return api.post('/menu-items', { menuId, productId, price });
      }
    },
    onSuccess: () => {
      toast.success('Price updated in matrix!');
      queryClient.invalidateQueries(['priceMatrix']);
      queryClient.invalidateQueries(['ownerMenus']);
      setEditingCell(null);
    },
    onError: (err) => toast.error(err.message || 'Failed to update price.')
  });

  // Adjust Prices (%) Mutation
  const adjustPriceMutation = useMutation({
    mutationFn: ({ menuId, percentage, sourceMode }) =>
      api.post(`/menus/${menuId}/adjust-prices`, { percentage, sourceMode }),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'Menu prices adjusted!');
      queryClient.invalidateQueries(['priceMatrix']);
      queryClient.invalidateQueries(['ownerMenus']);
      setAdjustModalMenu(null);
    },
    onError: (err) => toast.error(err.message || 'Failed to adjust menu prices.')
  });

  // Auto-Fill / Populate Missing Menu Items Mutation
  const fillMissingMutation = useMutation({
    mutationFn: ({ menuId, percentage, overwriteExisting }) =>
      api.post(`/menus/${menuId}/fill-missing`, { percentage, overwriteExisting }),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'Populated menu items successfully!');
      queryClient.invalidateQueries(['priceMatrix']);
      queryClient.invalidateQueries(['ownerMenus']);
      setFillModalMenu(null);
    },
    onError: (err) => toast.error(err.message || 'Failed to populate menu items.')
  });

  // Remove Product from Menu Mutation
  const removeProductMutation = useMutation({
    mutationFn: (menuItemId) => api.delete(`/menu-items/${menuItemId}`),
    onSuccess: () => {
      toast.success('Removed product from menu!');
      queryClient.invalidateQueries(['priceMatrix']);
      queryClient.invalidateQueries(['ownerMenus']);
      setEditingCell(null);
    },
    onError: (err) => toast.error(err.message || 'Failed to remove item.')
  });

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleCategoryChange = (catId) => {
    setSelectedCategory(catId);
    setCurrentPage(1);
  };

  // CSV Export Report Generator
  const downloadCSVReport = () => {
    if (products.length === 0 || menus.length === 0) return;

    let csvContent = 'data:text/csv;charset=utf-8,';
    const headerRow = ['Product Name', 'Category', 'Prep Time', ...menus.map((m) => `"${m.name}"`)].join(',');
    csvContent += headerRow + '\r\n';

    products.forEach((p) => {
      const row = [
        `"${p.name.replace(/"/g, '""')}"`,
        `"${p.category?.name || 'General'}"`,
        `"${p.prepTime || '15 mins'}"`,
        ...menus.map((m) => {
          const item = matrix[p._id]?.[m._id];
          return item ? item.price : 'N/A';
        })
      ];
      csvContent += row.join(',') + '\r\n';
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Price_Matrix_Report_Page${currentPage}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CSV Price Matrix report downloaded!');
  };

  // Base menu price lookup for the item currently being edited/added
  const baseMenu = menus.find((m) => m.isBaseMenu);
  const basePriceForCell = editingCell && baseMenu ? matrix[editingCell.productId]?.[baseMenu._id]?.price : undefined;

  React.useEffect(() => {
    if (editingCell) {
      setEditPriceInput(
        editingCell.currentPrice !== undefined && editingCell.currentPrice !== ''
          ? String(editingCell.currentPrice)
          : ''
      );
    }
  }, [editingCell]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-extrabold text-lg">
            {meta.total ?? products.length}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Products</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Server Paginated Items</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-extrabold text-lg">
            {menus.length}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Digital Menus</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Compared Across Columns</p>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center font-extrabold text-lg">
            {pageSize}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Items Per Page</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white">High Scale Performance</p>
          </div>
        </div>
      </div>

      {/* Average Menu % Markup Summary Banner */}
      {baseMenu && menus.length > 1 && (
        <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/60 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-indigo-950 dark:text-indigo-200">
            <StarSolidIcon className="w-4 h-4 text-amber-500" />
            <span>Average Menu Markups vs Base ({baseMenu.name}):</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {menus.map((m) => {
              if (m.isBaseMenu) return null;
              let totalPct = 0;
              let count = 0;
              products.forEach((p) => {
                const baseP = matrix[p._id]?.[baseMenu._id]?.price;
                const targetP = matrix[p._id]?.[m._id]?.price;
                if (baseP !== undefined && targetP !== undefined && baseP > 0) {
                  totalPct += ((targetP - baseP) / baseP) * 100;
                  count++;
                }
              });
              const avg = count > 0 ? totalPct / count : 0;

              return (
                <span
                  key={m._id}
                  className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs"
                >
                  <span className="text-slate-600 dark:text-slate-400">{m.name}:</span>
                  <span
                    className={`font-black ${
                      avg > 0
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : avg < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {avg > 0 ? `+${avg.toFixed(1)}%` : `${avg.toFixed(1)}%`}
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Toolbar Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        {/* Search */}
        <div className="relative w-full md:w-72">
          <MagnifyingGlassIcon className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={handleSearchChange}
            placeholder="Search catalog products..."
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>

        {/* Category Pills */}
        <div className="flex gap-2 overflow-x-auto scrollbar-none py-1">
          <button
            onClick={() => handleCategoryChange('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition whitespace-nowrap ${
              selectedCategory === 'ALL'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              onClick={() => handleCategoryChange(cat._id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition whitespace-nowrap ${
                selectedCategory === cat._id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Toolbar Buttons & Mode Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Segmented Control */}
          <div className="p-1 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center gap-1 text-[11px] font-bold">
            <button
              onClick={() => setMatrixViewMode('COMBINED')}
              className={`px-2.5 py-1 rounded-lg transition ${
                matrixViewMode === 'COMBINED'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              LKR + %
            </button>
            <button
              onClick={() => setMatrixViewMode('VARIANCE')}
              className={`px-2.5 py-1 rounded-lg transition ${
                matrixViewMode === 'VARIANCE'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              % Table
            </button>
            <button
              onClick={() => setMatrixViewMode('LKR')}
              className={`px-2.5 py-1 rounded-lg transition ${
                matrixViewMode === 'LKR'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              LKR Only
            </button>
          </div>

          <button
            onClick={() => {
              setCreateFormData({ name: '', description: '', status: 'ACTIVE', isBaseMenu: menus.length === 0 });
              setCreateModalOpen(true);
            }}
            className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Create Menu</span>
          </button>

          {menus.length > 0 && (
            <button
              onClick={() => {
                const firstNonBase = menus.find((m) => !m.isBaseMenu) || menus[0];
                setAdjustModalMenu(firstNonBase);
                setAdjustPercentage('15');
                setAdjustSourceMode('BASE_MENU');
              }}
              className="py-2 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm"
            >
              <CalculatorIcon className="w-4 h-4" />
              <span>% Bulk Price Adjust</span>
            </button>
          )}

          <button
            onClick={downloadCSVReport}
            className="py-2 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs hover:bg-slate-800 transition flex items-center justify-center gap-2 whitespace-nowrap shadow-sm"
          >
            <ArrowDownTrayIcon className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Main Price Matrix Table Container with Sticky Freeze-Panes */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-500">Fetching Paginated Price Matrix...</p>
          </div>
        ) : menus.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            No menus created yet for this branch. Please create a menu first!
          </div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            No catalog products matched your query.
          </div>
        ) : (
          <>
            {/* Scroll Container with Fixed Max Height for Stable Sticky Header */}
            <div className="overflow-auto max-h-[580px] relative scrollbar-thin">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-extrabold text-slate-500 uppercase tracking-wider">
                    {/* Double Sticky Corner Header */}
                    <th className="px-6 py-4 sticky top-0 left-0 z-30 bg-slate-100 dark:bg-slate-800 border-r border-b border-slate-200 dark:border-slate-700 min-w-[260px] shadow-sm">
                      Product Details
                    </th>
                    {/* Sticky Table Header Columns */}
                    {menus.map((m) => (
                      <th
                        key={m._id}
                        className="px-6 py-3 text-center min-w-[170px] sticky top-0 z-20 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-sm"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span className="font-extrabold text-slate-900 dark:text-white text-sm block">
                            {m.name}
                          </span>
                          {m.isBaseMenu ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400">
                              <StarSolidIcon className="w-2.5 h-2.5 text-amber-500" />
                              Base Menu
                            </span>
                          ) : (
                            <div className="flex items-center gap-1 mt-0.5">
                              <button
                                onClick={() => {
                                  setAdjustModalMenu(m);
                                  setAdjustPercentage('15');
                                  setAdjustSourceMode('BASE_MENU');
                                }}
                                className="px-2 py-0.5 rounded-md bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 text-[10px] font-bold flex items-center gap-1 transition shadow-2xs"
                                title={`Adjust prices for ${m.name} by percentage (%)`}
                              >
                                <CalculatorIcon className="w-3 h-3" />
                                <span>% Adjust</span>
                              </button>

                              <button
                                onClick={() => {
                                  setFillModalMenu(m);
                                  setFillPercentage('15');
                                  setFillOverwrite(false);
                                }}
                                className="px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-bold transition shadow-2xs"
                                title={`Populate missing products into ${m.name}`}
                              >
                                <span>+ Fill</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {products.map((prod) => {
                    const prices = menus.map((m) => matrix[prod._id]?.[m._id]?.price).filter((p) => p !== undefined);
                    const hasVariance = new Set(prices).size > 1;

                    return (
                      <tr key={prod._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                        {/* Sticky Left Product Column */}
                        <td className="px-6 py-4 sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-sm">
                          <div className="flex items-center gap-3">
                            {prod.image ? (
                              <img src={prod.image} alt={prod.name} className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-800" />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 font-bold">
                                <PhotoIcon className="w-5 h-5" />
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                                <span>{prod.name}</span>
                                {hasVariance && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400">
                                    Price Variant
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                                <span>{prod.category?.name || 'General'}</span>
                                <span>•</span>
                                <span>{prod.prepTime || '15 mins'}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Menu Price Cells */}
                        {menus.map((menu) => {
                          const cellData = matrix[prod._id]?.[menu._id];
                          const price = cellData?.price;
                          const isIncluded = price !== undefined;

                          const basePrice = baseMenu ? matrix[prod._id]?.[baseMenu._id]?.price : undefined;
                          let varPct = null;
                          if (isIncluded && basePrice !== undefined && basePrice > 0 && !menu.isBaseMenu) {
                            varPct = ((price - basePrice) / basePrice) * 100;
                          }

                          return (
                            <td key={menu._id} className="px-6 py-4 text-center">
                              {isIncluded ? (
                                <button
                                  onClick={() =>
                                    setEditingCell({
                                      productId: prod._id,
                                      productName: prod.name,
                                      menuId: menu._id,
                                      menuName: menu.name,
                                      menuItemId: cellData.menuItemId,
                                      currentPrice: price
                                    })
                                  }
                                  className={`group inline-flex flex-col items-center justify-center p-2.5 rounded-xl border transition w-full ${
                                    matrixViewMode === 'VARIANCE'
                                      ? 'bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800'
                                      : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                  }`}
                                >
                                  {/* Pure % Variance Mode View */}
                                  {matrixViewMode === 'VARIANCE' ? (
                                    <>
                                      {menu.isBaseMenu ? (
                                        <span className="font-extrabold text-amber-600 dark:text-amber-400 text-sm">
                                          0.0% (Base)
                                        </span>
                                      ) : varPct !== null ? (
                                        <span
                                          className={`font-black text-sm ${
                                            varPct > 0
                                              ? 'text-indigo-600 dark:text-indigo-400'
                                              : varPct < 0
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-slate-600'
                                          }`}
                                        >
                                          {varPct > 0 ? `+${varPct.toFixed(1)}%` : `${varPct.toFixed(1)}%`}
                                        </span>
                                      ) : (
                                        <span className="font-extrabold text-slate-400 text-xs">N/A</span>
                                      )}
                                      <span className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                        LKR {price.toFixed(2)}
                                      </span>
                                    </>
                                  ) : (
                                    /* Combined / LKR Mode View */
                                    <>
                                      <span className="font-extrabold text-emerald-700 dark:text-emerald-300 text-sm">
                                        LKR {price.toFixed(2)}
                                      </span>

                                      {/* Per-Cell Percentage Variance Badge */}
                                      {menu.isBaseMenu ? (
                                        <span className="text-[9px] font-black uppercase text-amber-600 dark:text-amber-400 mt-0.5">
                                          Base Price
                                        </span>
                                      ) : varPct !== null && matrixViewMode !== 'LKR' ? (
                                        <span
                                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded mt-0.5 inline-flex items-center gap-0.5 ${
                                            varPct > 0
                                              ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                                              : varPct < 0
                                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                          }`}
                                        >
                                          {varPct > 0 ? `+${varPct.toFixed(1)}%` : `${varPct.toFixed(1)}%`}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70 font-semibold group-hover:underline flex items-center gap-1 mt-0.5">
                                          <PencilSquareIcon className="w-3 h-3" /> Edit Price
                                        </span>
                                      )}
                                    </>
                                  )}
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setEditingCell({
                                      productId: prod._id,
                                      productName: prod.name,
                                      menuId: menu._id,
                                      menuName: menu.name,
                                      menuItemId: null,
                                      currentPrice: ''
                                    });
                                  }}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 hover:text-emerald-600 hover:border-emerald-500 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 text-xs font-semibold transition w-full"
                                >
                                  <PlusIcon className="w-3.5 h-3.5" />
                                  Add to Menu
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Server Pagination Footer */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, meta.total || products.length)} of {meta.total || products.length} products
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                </button>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Page {currentPage} of {meta.totalPages || 1}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(p + 1, meta.totalPages || 1))}
                  disabled={currentPage >= (meta.totalPages || 1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Create New Menu Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create New Digital Menu"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMenuMutation.mutate(createFormData);
          }}
          className="space-y-4"
        >
          <FormInput
            label="Menu Title"
            placeholder="e.g. VIP Lounge Menu, Weekend Breakfast"
            value={createFormData.name}
            onChange={(e) => setCreateFormData({ ...createFormData, name: e.target.value })}
            required
          />

          <FormTextarea
            label="Description"
            placeholder="Brief overview of this menu..."
            value={createFormData.description}
            onChange={(e) => setCreateFormData({ ...createFormData, description: e.target.value })}
          />

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={createFormData.isBaseMenu}
                onChange={(e) => setCreateFormData({ ...createFormData, isBaseMenu: e.target.checked })}
                className="w-4 h-4 accent-amber-500 rounded"
              />
              <span className="flex items-center gap-1.5">
                <StarSolidIcon className="w-4 h-4 text-amber-500" />
                Set as Base Menu for this Branch
              </span>
            </label>
            <p className="text-[11px] text-slate-400 mt-1 pl-7">
              Only one base menu exists per branch. Baseline for menu pricing variants.
            </p>
          </div>

          <button
            type="submit"
            disabled={createMenuMutation.isPending}
            className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 transition shadow-md"
          >
            {createMenuMutation.isPending ? 'Creating Menu...' : 'Create Menu Column'}
          </button>
        </form>
      </Modal>

      {/* Edit / Set Single Item Price Modal */}
      <Modal
        isOpen={!!editingCell}
        onClose={() => setEditingCell(null)}
        title={`Set Price for ${editingCell?.productName} in "${editingCell?.menuName}"`}
      >
        {editingCell && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const isNew = !editingCell.menuItemId;
              const newP = Number(editPriceInput);
              const oldStr = editingCell.currentPrice !== undefined && editingCell.currentPrice !== ''
                ? ` (current: LKR ${Number(editingCell.currentPrice).toFixed(2)})`
                : '';
              const confirmMsg = isNew
                ? `Are you sure you want to add "${editingCell.productName}" to "${editingCell.menuName}" with price LKR ${newP.toFixed(2)}?`
                : `Are you sure you want to change price of "${editingCell.productName}" in "${editingCell.menuName}"${oldStr} to LKR ${newP.toFixed(2)}?`;

              if (!window.confirm(confirmMsg)) return;

              updatePriceMutation.mutate({
                menuItemId: editingCell.menuItemId,
                menuId: editingCell.menuId,
                productId: editingCell.productId,
                price: newP
              });
            }}
            className="space-y-4"
          >
            {/* Quick Percentage Calculator Helper from Base Menu */}
            {basePriceForCell !== undefined && baseMenu && (
              <div className="p-3.5 rounded-2xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <StarSolidIcon className="w-4 h-4 text-amber-500" />
                    Base Price ({baseMenu.name}):
                  </span>
                  <span className="font-black text-amber-600 dark:text-amber-400 text-sm">
                    LKR {basePriceForCell.toFixed(2)}
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Quick-calculate target price based on Base Menu:
                </p>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditPriceInput(basePriceForCell.toFixed(2))}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition shadow-2xs"
                  >
                    Base ({basePriceForCell.toFixed(2)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditPriceInput((basePriceForCell * 1.10).toFixed(2))}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition shadow-2xs"
                  >
                    +10% ({(basePriceForCell * 1.10).toFixed(2)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditPriceInput((basePriceForCell * 1.15).toFixed(2))}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition shadow-2xs"
                  >
                    +15% ({(basePriceForCell * 1.15).toFixed(2)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditPriceInput((basePriceForCell * 1.20).toFixed(2))}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition shadow-2xs"
                  >
                    +20% ({(basePriceForCell * 1.20).toFixed(2)})
                  </button>
                </div>

                {/* Custom % Input & Apply */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Custom % (e.g. 12.5)"
                    className="w-36 px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    id="singleCustomPercentInput"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = Number(e.currentTarget.value);
                        if (!isNaN(val)) {
                          setEditPriceInput((basePriceForCell * (1 + val / 100)).toFixed(2));
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('singleCustomPercentInput');
                      const val = Number(el?.value);
                      if (!isNaN(val) && el?.value !== '') {
                        setEditPriceInput((basePriceForCell * (1 + val / 100)).toFixed(2));
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition"
                  >
                    Apply %
                  </button>
                </div>
              </div>
            )}

            <FormInput
              label="Price for This Specific Menu (LKR)"
              type="number"
              step="0.01"
              placeholder="e.g. 750.00"
              value={editPriceInput}
              onChange={(e) => setEditPriceInput(e.target.value)}
              required
            />

            <div className="flex gap-3 pt-2">
              {editingCell.menuItemId && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Are you sure you want to remove "${editingCell.productName}" and its price from "${editingCell.menuName}"?`)) {
                      removeProductMutation.mutate(editingCell.menuItemId);
                    }
                  }}
                  className="py-2.5 px-4 rounded-xl border border-rose-200 text-rose-600 font-semibold text-xs hover:bg-rose-50 transition"
                >
                  Remove From Menu
                </button>
              )}

              <button
                type="submit"
                disabled={updatePriceMutation.isPending}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition"
              >
                {updatePriceMutation.isPending ? 'Updating...' : 'Save Matrix Price'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Adjust Prices (%) Modal */}
      <Modal
        isOpen={!!adjustModalMenu}
        onClose={() => setAdjustModalMenu(null)}
        title={`Adjust Item Prices for "${adjustModalMenu?.name}"`}
      >
        {adjustModalMenu && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const pVal = Number(adjustPercentage);
              const modeText = adjustSourceMode === 'BASE_MENU' ? 'Base Menu' : 'Current Menu';
              const confirmMsg = `Are you sure you want to adjust all item prices in "${adjustModalMenu.name}" by ${pVal >= 0 ? '+' : ''}${pVal}% based on ${modeText}?`;

              if (!window.confirm(confirmMsg)) return;

              adjustPriceMutation.mutate({
                menuId: adjustModalMenu._id,
                percentage: pVal,
                sourceMode: adjustSourceMode
              });
            }}
            className="space-y-4"
          >
            <FormSelect
              label="Target Menu to Adjust"
              value={adjustModalMenu._id}
              onChange={(e) => {
                const selected = menus.find((m) => m._id === e.target.value);
                if (selected) setAdjustModalMenu(selected);
              }}
              options={menus.map((m) => ({
                value: m._id,
                label: `${m.name} ${m.isBaseMenu ? '(Base Menu ★)' : ''}`
              }))}
              required
            />

            <FormInput
              label="Percentage Adjustment (%)"
              type="number"
              step="0.1"
              placeholder="e.g. 15 for +15%, -10 for -10%"
              value={adjustPercentage}
              onChange={(e) => setAdjustPercentage(e.target.value)}
              required
            />

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Calculation Baseline Source
              </label>

              <div className="space-y-2 bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700">
                <label className="flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    name="sourceModeMatrix"
                    value="BASE_MENU"
                    checked={adjustSourceMode === 'BASE_MENU'}
                    onChange={() => setAdjustSourceMode('BASE_MENU')}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Calculate relative to <strong>Base Menu</strong> prices (Recommended)</span>
                </label>

                <label className="flex items-center gap-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="radio"
                    name="sourceModeMatrix"
                    value="CURRENT_MENU"
                    checked={adjustSourceMode === 'CURRENT_MENU'}
                    onChange={() => setAdjustSourceMode('CURRENT_MENU')}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Calculate relative to <strong>Current Menu</strong> prices</span>
                </label>
              </div>
            </div>

            {/* Math Sample Preview Box */}
            <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs space-y-1">
              <span className="font-bold text-indigo-900 dark:text-indigo-300 block">Sample Price Math Preview:</span>
              <p className="text-slate-600 dark:text-slate-400">
                Baseline Item Price: <span className="font-bold text-slate-900 dark:text-white">100.00 LKR</span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Adjustment: <span className="font-bold text-emerald-600 dark:text-emerald-400">{Number(adjustPercentage) >= 0 ? `+${adjustPercentage}` : adjustPercentage}%</span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                New Calculated Price: <span className="font-black text-indigo-600 dark:text-indigo-400">{(100 * (1 + Number(adjustPercentage || 0) / 100)).toFixed(2)} LKR</span>
              </p>
            </div>

            <button
              type="submit"
              disabled={adjustPriceMutation.isPending}
              className="w-full py-3 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 transition flex items-center justify-center gap-2 shadow-md"
            >
              <CalculatorIcon className="w-4 h-4" />
              {adjustPriceMutation.isPending ? 'Calculating & Updating Prices...' : `Apply ${Number(adjustPercentage) >= 0 ? '+' : ''}${adjustPercentage}% Price Change`}
            </button>
          </form>
        )}
      </Modal>

      {/* Auto-Fill / Populate Menu Modal */}
      <Modal
        isOpen={!!fillModalMenu}
        onClose={() => setFillModalMenu(null)}
        title={`Auto-Fill / Sync Products into "${fillModalMenu?.name}"`}
      >
        {fillModalMenu && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const pVal = Number(fillPercentage);
              const confirmMsg = fillOverwrite
                ? `Are you sure you want to populate "${fillModalMenu.name}" with a +${pVal}% markup and OVERWRITE existing prices?`
                : `Are you sure you want to populate missing items into "${fillModalMenu.name}" with a +${pVal}% markup?`;

              if (!window.confirm(confirmMsg)) return;

              fillMissingMutation.mutate({
                menuId: fillModalMenu._id,
                percentage: pVal,
                overwriteExisting: fillOverwrite
              });
            }}
            className="space-y-4"
          >
            <FormSelect
              label="Select Target Menu to Populate"
              value={fillModalMenu._id}
              onChange={(e) => {
                const selected = menus.find((m) => m._id === e.target.value);
                if (selected) setFillModalMenu(selected);
              }}
              options={menus.map((m) => ({
                value: m._id,
                label: `${m.name} ${m.isBaseMenu ? '(Base Menu ★)' : ''}`
              }))}
              required
            />

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Instantly populate missing catalog products from the <strong>Base Menu</strong> into <strong>"{fillModalMenu.name}"</strong> with an optional percentage markup.
            </p>

            <FormInput
              label="Percentage Markup on Base Price (%)"
              type="number"
              step="0.1"
              placeholder="e.g. 15 for +15% markup, 0 for same base price"
              value={fillPercentage}
              onChange={(e) => setFillPercentage(e.target.value)}
              required
            />

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fillOverwrite}
                  onChange={(e) => setFillOverwrite(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Overwrite existing product prices in this menu</span>
              </label>
              <p className="text-[11px] text-slate-400 mt-1 pl-7">
                Leave unchecked to fill missing products only while preserving existing item prices.
              </p>
            </div>

            {/* Math Sample Preview Box */}
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
              <span className="font-bold text-emerald-900 dark:text-emerald-300 block">Auto-Fill Calculation Preview:</span>
              <p className="text-slate-600 dark:text-slate-400">
                Base Menu Item Price: <span className="font-bold text-slate-900 dark:text-white">1,000.00 LKR</span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Markup Applied: <span className="font-bold text-emerald-600 dark:text-emerald-400">+{fillPercentage}%</span>
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                New Target Menu Item Price: <span className="font-black text-emerald-600 dark:text-emerald-400">{(1000 * (1 + Number(fillPercentage || 0) / 100)).toFixed(2)} LKR</span>
              </p>
            </div>

            <button
              type="submit"
              disabled={fillMissingMutation.isPending}
              className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 transition flex items-center justify-center gap-2 shadow-md"
            >
              <SparklesIcon className="w-4 h-4" />
              {fillMissingMutation.isPending ? 'Populating Menu Products...' : `Populate "${fillModalMenu.name}" (+${fillPercentage}%)`}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default PriceMatrixView;
