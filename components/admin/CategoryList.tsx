'use client'

import { useTable, useDelete, useForm, useCreateMany } from "@refinedev/core"
import {
  Edit,
  Trash2,
  Plus,
  Loader2,
  Save,
  Search,
  FileDown,
  Upload,
  CheckCircle,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  X,
} from "lucide-react"
import { useState, useRef } from "react"
import { Modal, ConfirmModal } from "./Modal"
import Papa from "papaparse"
import * as XLSX from "xlsx"
import { toast } from "sonner"

export const CategoryList = ({ embedded = false }: { embedded?: boolean }) => {
  const result = useTable({
    resource: "categories",
    pagination: { pageSize: 25 },
    sorters: { initial: [{ field: "name", order: "asc" }] },
    syncWithLocation: !embedded,
  })

  const tableQuery = (result as any).tableQuery
  const categories = tableQuery?.data?.data || []
  const totalCategories = tableQuery?.data?.total ?? categories.length
  const isLoading = tableQuery?.isLoading

  const {
    setFilters,
    current,
    setCurrent,
    currentPage,
    setCurrentPage,
    pageCount,
  } = result as any

  const activePage = currentPage || current || 1
  const goToPage = setCurrentPage || setCurrent

  const { mutate: deleteRecord } = useDelete()

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchValue, setSearchValue] = useState("")
  const [newName, setNewName] = useState("")
  const [newSlug, setNewSlug] = useState("")

  const createForm = useForm({
    resource: "categories",
    action: "create",
    onMutationSuccess: () => {
      toast.success("Category created")
      setIsCreateOpen(false)
      setNewName("")
      setNewSlug("")
      tableQuery?.refetch?.()
    },
    onMutationError: (err) => toast.error(err.message || "Failed to create category"),
  })

  const editForm = useForm({
    resource: "categories",
    action: "edit",
    id: selectedId || undefined,
    onMutationSuccess: () => {
      toast.success("Category updated")
      setIsEditOpen(false)
      tableQuery?.refetch?.()
    },
    onMutationError: (err) => toast.error(err.message || "Failed to update category"),
  })

  const { mutate: createMany, isLoading: isImporting } = useCreateMany() as any

  const slugify = (str: string) => {
    return str
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
  }

  const [isImportOpen, setIsImportOpen] = useState(false)
  const [importData, setImportData] = useState<any[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const ext = file.name.split(".").pop()?.toLowerCase()

    if (ext === "csv") {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => processImportData(results.data),
        error: (err) => toast.error("CSV Parsing error: " + err.message),
      })
    } else if (ext === "xlsx" || ext === "xls") {
      const reader = new FileReader()
      reader.onload = (evt) => {
        const bstr = evt.target?.result
        const wb = XLSX.read(bstr, { type: "binary" })
        const wsname = wb.SheetNames[0]
        const ws = wb.Sheets[wsname]
        const data = XLSX.utils.sheet_to_json(ws)
        processImportData(data)
      }
      reader.readAsBinaryString(file)
    } else {
      toast.error("Unsupported file format. Please use CSV or Excel.")
    }
  }

  const processImportData = (data: any[]) => {
    const formatted = data
      .filter((row) => row.name || row.Name || row.category || row.Category)
      .map((row) => {
        const name = row.name || row.Name || row.category || row.Category
        const slug = row.slug || row.Slug || slugify(name)
        return { name, slug }
      })

    if (formatted.length === 0) {
      toast.error("No valid category names found in file.")
      return
    }
    setImportData(formatted)
  }

  const handleImportSubmit = () => {
    createMany(
      {
        resource: "categories",
        values: importData,
        successNotification: () => ({
          message: `${importData.length} categories imported successfully`,
          type: "success",
        }),
      },
      {
        onSuccess: () => {
          setIsImportOpen(false)
          setImportData([])
          tableQuery?.refetch?.()
        },
        onError: (err: any) => {
          toast.error("Import failed: " + err.message)
        },
      }
    )
  }

  const handleSearch = (val: string) => {
    setSearchValue(val)
    setFilters([{ field: "name", operator: "contains", value: val || undefined }], "replace")
    goToPage?.(1)
  }

  const handleEditClick = (id: string) => {
    setSelectedId(id)
    setIsEditOpen(true)
  }

  const handleDeleteClick = (id: string) => {
    setSelectedId(id)
    setIsDeleteOpen(true)
  }

  const inputClasses =
    "w-full h-10 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium text-zinc-900"
  const labelClasses = "text-[10px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block"

  if (isLoading) {
    return (
      <div className="p-12 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-7 w-7 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">Loading Categories...</p>
      </div>
    )
  }

  const editRecord = ((editForm as any).queryResult || (editForm as any).query)?.data?.data

  return (
    <div className={embedded ? "space-y-3 text-zinc-900 font-sans" : "space-y-4 text-zinc-900 font-sans pb-10"}>
      {/* Header / Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {embedded ? (
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-base font-black uppercase tracking-tight text-zinc-900">Categories</h2>
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {totalCategories} total
            </span>
          </div>
        ) : (
          <div className="flex items-baseline gap-3">
            <h1 className="text-2xl font-black uppercase tracking-tight">Categories</h1>
            <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
              {totalCategories} total
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center gap-1.5 bg-white border border-zinc-200 text-zinc-700 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-zinc-50 transition-all"
          >
            <Upload size={14} /> Import
          </button>
          <button
            type="button"
            onClick={() => {
              setNewName("")
              setNewSlug("")
              setIsCreateOpen(true)
            }}
            className="inline-flex items-center gap-1.5 bg-zinc-900 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold hover:bg-zinc-800 transition-all shadow-sm"
          >
            <Plus size={14} /> New Category
          </button>
        </div>
      </div>

      {/* Compact Search */}
      <div className="bg-white px-3 py-2 rounded-xl border border-zinc-200 shadow-sm flex items-center gap-2">
        <Search className="text-zinc-400 shrink-0" size={14} />
        <input
          type="text"
          value={searchValue}
          placeholder="Search categories..."
          onChange={(e) => handleSearch(e.target.value)}
          className="flex-1 outline-none text-xs bg-transparent font-sans placeholder:text-zinc-400"
        />
        {searchValue && (
          <button type="button" onClick={() => handleSearch("")} className="text-zinc-400 hover:text-zinc-700 p-0.5">
            <X size={13} />
          </button>
        )}
      </div>

      {/* Compact Table */}
      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden font-sans text-xs">
        <table className="w-full text-left">
          <thead>
            <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70 text-[10px] uppercase tracking-widest">
              <th className="px-4 py-2.5">Category Name</th>
              <th className="px-4 py-2.5">Slug</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {categories.map((cat: any) => (
              <tr key={cat.id} className="hover:bg-zinc-50/70 transition-colors">
                <td className="px-4 py-2 font-bold text-zinc-900">{cat.name}</td>
                <td className="px-4 py-2 font-mono text-[11px] text-zinc-400">{cat.slug}</td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => handleEditClick(cat.id)}
                      className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-all"
                      title="Edit Category"
                    >
                      <Edit size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClick(cat.id)}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                      title="Delete Category"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {categories.length === 0 && (
              <tr>
                <td colSpan={3} className="py-10 text-center text-zinc-400 font-semibold">
                  No categories found.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {pageCount > 1 && (
          <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50/60 border-t border-zinc-100 text-[11px]">
            <span className="text-zinc-500 font-semibold">
              Page <strong className="text-zinc-900">{activePage}</strong> / {pageCount}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activePage <= 1}
                onClick={() => goToPage(activePage - 1)}
                className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
              >
                <ArrowLeft size={13} /> Prev
              </button>
              <button
                type="button"
                disabled={activePage >= pageCount}
                onClick={() => goToPage(activePage + 1)}
                className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CREATE MODAL */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create Category" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createForm.onFinish({ name: newName.trim(), slug: newSlug.trim() || slugify(newName) })
          }}
          className="p-6 space-y-4 not-italic"
        >
          <div>
            <label className={labelClasses}>Category Name</label>
            <input
              name="name"
              required
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value)
                setNewSlug(slugify(e.target.value))
              }}
              className={inputClasses}
              placeholder="e.g. Industrial Machinery"
            />
          </div>
          <div>
            <label className={labelClasses}>URL Slug</label>
            <input
              name="slug"
              required
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value)}
              className={inputClasses}
              placeholder="e.g. industrial-machinery"
            />
          </div>
          <div className="flex justify-end pt-2">
            <button
              disabled={createForm.formLoading}
              className="bg-zinc-900 text-white px-6 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2"
            >
              {createForm.formLoading ? <Loader2 size={16} className="animate-spin" /> : <><Save size={15} /> Create</>}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Update Category" maxWidth="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const d = Object.fromEntries(new FormData(e.currentTarget))
            editForm.onFinish(d)
          }}
          className="p-6 space-y-4 not-italic"
        >
          <div>
            <label className={labelClasses}>Category Name</label>
            <input
              name="name"
              defaultValue={editRecord?.name}
              key={editRecord?.name}
              required
              className={inputClasses}
            />
          </div>
          <div className="flex justify-end pt-2">
            <button
              disabled={editForm.formLoading}
              className="bg-zinc-900 text-white px-6 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2"
            >
              {editForm.formLoading ? <Loader2 size={16} className="animate-spin" /> : <><Save size={15} /> Save</>}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={() =>
          deleteRecord(
            { resource: "categories", id: selectedId! },
            {
              onSuccess: () => {
                toast.success("Category deleted")
                tableQuery?.refetch?.()
              },
              onError: (err: any) =>
                toast.error(
                  err?.message?.includes("foreign key") || err?.statusCode === 409
                    ? "Cannot delete a category currently assigned to lots."
                    : err?.message || "Failed to delete category"
                ),
            }
          )
        }
        title="Delete Category"
        message="Are you sure? Categories assigned to active lots cannot be removed."
        confirmText="Delete"
        variant="danger"
      />

      {/* Import Modal */}
      <Modal
        isOpen={isImportOpen}
        onClose={() => {
          setIsImportOpen(false)
          setImportData([])
        }}
        title="Import Categories"
        maxWidth="max-w-xl"
      >
        <div className="p-6 space-y-5 font-sans not-italic">
          {!importData.length ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-zinc-200 rounded-2xl p-10 flex flex-col items-center justify-center gap-3 hover:border-primary/40 hover:bg-zinc-50 transition-all cursor-pointer group"
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".csv,.xlsx,.xls"
                className="hidden"
              />
              <div className="h-14 w-14 bg-zinc-900 rounded-2xl flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                <FileDown className="text-white" size={24} />
              </div>
              <div className="text-center">
                <p className="text-xs font-black uppercase tracking-widest text-zinc-900">Drop CSV / Excel File</p>
                <p className="text-[10px] font-semibold text-zinc-400 mt-1">Supports .CSV, .XLSX, .XLS</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CheckCircle size={18} className="text-emerald-600" />
                  <p className="text-xs font-bold text-zinc-900">{importData.length} categories detected</p>
                </div>
                <button
                  type="button"
                  onClick={() => setImportData([])}
                  className="text-[11px] font-bold text-rose-500 hover:text-rose-600"
                >
                  Reset File
                </button>
              </div>

              <div className="bg-zinc-50 rounded-xl border border-zinc-200 overflow-hidden max-h-[240px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-100/70 border-b border-zinc-200 sticky top-0 text-[10px] uppercase text-zinc-500">
                    <tr>
                      <th className="px-3.5 py-2">Name</th>
                      <th className="px-3.5 py-2">Slug</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {importData.map((row, i) => (
                      <tr key={i}>
                        <td className="px-3.5 py-2 font-semibold text-zinc-900">{row.name}</td>
                        <td className="px-3.5 py-2 font-mono text-zinc-400">{row.slug}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={isImporting}
                className="w-full bg-zinc-900 text-white py-3 rounded-xl font-bold text-xs hover:bg-primary transition-all flex items-center justify-center gap-2"
              >
                {isImporting ? <Loader2 size={16} className="animate-spin" /> : <><Upload size={16} /> Import {importData.length} Categories</>}
              </button>
            </div>
          )}

          <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 flex items-start gap-2.5 text-[11px] text-zinc-500">
            <AlertCircle className="text-zinc-400 shrink-0 mt-0.5" size={14} />
            <p>
              Include a column named <strong className="text-zinc-800">Name</strong> or{" "}
              <strong className="text-zinc-800">Category</strong>. Slugs are auto-generated if missing.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
