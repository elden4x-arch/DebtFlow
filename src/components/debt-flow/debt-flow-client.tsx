
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, User as UserIcon, RefreshCw, X, FileText, Download, Shield } from "lucide-react";
import { ThemeToggle } from "../theme-toggle";
import { BackupManager } from "../backup-manager";
import { storageService, DebtRecord as StorageDebtRecord, LocalName as StorageLocalName } from "@/lib/storage";


// Use types from storage service
type DebtRecord = StorageDebtRecord;
type LocalName = StorageLocalName;

interface InvoiceDetails {
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
}

export const DebtManager = () => {
  const { toast } = useToast();
  
  const [debtorName, setDebtorName] = useState("");
  const [amount, setAmount] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [debtRecords, setDebtRecords] = useState<DebtRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<DebtRecord[]>([]);
  const [selectedDebtor, setSelectedDebtor] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(true);
  
  const [invoice, setInvoice] = useState<InvoiceDetails | null>(null);
  const [isInvoiceDialogOpen, setIsInvoiceDialogOpen] = useState(false);
  const [lastPayment, setLastPayment] = useState<number | null>(null);

  const [localNames, setLocalNames] = useState<LocalName[]>([]);
  const [newLocalName, setNewLocalName] = useState("");
  const [localSearchTerm, setLocalSearchTerm] = useState("");
  const [filteredLocalNames, setFilteredLocalNames] = useState<LocalName[]>([]);
  const invoicePrintRef = useRef<HTMLDivElement>(null);

  // --- Utility Functions ---
  const formatNumber = (num: number): string => {
    const formatted = num % 1 === 0 ? num.toString() : num.toFixed(2);
    return formatted.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  const handleExportPDF = async () => {
    const invoiceElement = invoicePrintRef.current;
    if (!invoiceElement || !invoice) {
        toast({
            title: "خطأ",
            description: "لا يوجد محتوى فاتورة لتصديره.",
            variant: "destructive",
        });
        return;
    }

    try {
        const canvas = await html2canvas(invoiceElement, {
            scale: 2, // Increase resolution
            useCORS: true,
            backgroundColor: null,
        });

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'pt',
            format: [canvas.width, canvas.height]
        });

        pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
        pdf.save(`invoice-${invoice.invoiceNumber}.pdf`);

    } catch (error) {
        console.error("Error exporting PDF:", error);
        toast({
            title: "فشل التصدير",
            description: "حدث خطأ أثناء إنشاء ملف PDF.",
            variant: "destructive",
        });
    }
  };


  // --- Data Fetching Logic ---
  useEffect(() => {
    fetchDataFromLocalStorage();
  }, []);

  const fetchDataFromLocalStorage = async () => {
    setLoading(true);
    try {
        const debtData = await storageService.loadDebtRecords();
        const namesData = await storageService.loadLocalNames();
        
        setDebtRecords(debtData.sort((a, b) => b.amount - a.amount));
        setLocalNames(namesData);
    } catch (error) {
        console.error('Error fetching data from storage:', error);
        toast({ title: "خطأ", description: "حدث خطأ في تحميل البيانات", variant: "destructive" });
    } finally {
        setLoading(false);
    }
  };
  
  // Auto-backup effect - triggers when debt records change
  useEffect(() => {
    if (debtRecords.length > 0) {
      // Debounce auto-backup to avoid too frequent saves
      const timer = setTimeout(() => {
        storageService.createAutoBackup().catch(console.error);
      }, 2000);
      
      return () => clearTimeout(timer);
    }
  }, [debtRecords]);

  // --- Filtering ---
  useEffect(() => {
    setFilteredRecords(
      searchTerm.trim() === "" ? debtRecords : debtRecords.filter(r => r.debtor_name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [searchTerm, debtRecords]);

  useEffect(() => {
    setFilteredLocalNames(
      localSearchTerm.trim() === "" ? localNames : localNames.filter(n => n.name.toLowerCase().includes(localSearchTerm.toLowerCase()))
    );
  }, [localSearchTerm, localNames]);
  

  // --- Core Actions ---
  const addLocalName = async () => {
    const nameToAdd = newLocalName.trim();
    if (!nameToAdd) return toast({ title: "خطأ", description: "يرجى إدخال اسم صحيح", variant: "destructive" });
    if (localNames.some(n => n.name === nameToAdd)) return toast({ title: "خطأ", description: "هذا الاسم موجود بالفعل", variant: "destructive" });
  
    const newNameEntry: LocalName = { id: `${Date.now()}`, name: nameToAdd };
    
    const updatedNames = [...localNames, newNameEntry];
    await storageService.saveLocalNames(updatedNames);
    setLocalNames(updatedNames);
    toast({ title: "تم الإضافة", description: `تم إضافة ${nameToAdd} للقائمة.` });
  
    setNewLocalName("");
    setLocalSearchTerm("");
  };

  const removeLocalName = async (nameId: string) => {
    const nameToRemove = localNames.find(n => n.id === nameId)?.name || "الاسم المحدد";

    const updatedNames = localNames.filter(n => n.id !== nameId);
    await storageService.saveLocalNames(updatedNames);
    setLocalNames(updatedNames);
    toast({ title: "تم الحذف", description: `تم حذف ${nameToRemove} من القائمة.` });
  };

  const recordOrPayDebt = async (isPayment: boolean) => {
    const name = debtorName.trim();
    const amountNum = parseFloat(amount);
    if (!name || !amount.trim() || isNaN(amountNum) || amountNum <= 0) {
      return toast({ title: "خطأ", description: "يرجى إدخال اسم ومبلغ صحيحين.", variant: "destructive" });
    }
        
    try {
        const existingRecord = debtRecords.find(r => r.debtor_name === name);
        if (isPayment && !existingRecord) throw new Error("لا يوجد دين مسجل لهذا الاسم");
        
        const newAmount = existingRecord ? (isPayment ? existingRecord.amount - amountNum : existingRecord.amount + amountNum) : amountNum;
        if (newAmount < 0) throw new Error("مبلغ السداد أكبر من الدين.");

        if(isPayment) {
            setLastPayment(amountNum);
        } else {
            setLastPayment(null);
        }

        const recordId = name; // Use name as ID for simplicity
        const newRecord: DebtRecord = { id: recordId, debtor_name: name, amount: newAmount };

        let updatedRecords = debtRecords.filter(r => r.id !== recordId);
        if (newAmount > 0) updatedRecords.push(newRecord);
        await storageService.saveDebtRecords(updatedRecords);
        setDebtRecords(updatedRecords.sort((a, b) => b.amount - a.amount));
        

        const actionText = isPayment ? "سداد" : "تسجيل";
        const message = newAmount <= 0 
            ? `تم تسديد دين ${name} بالكامل.`
            : (isPayment ? `تم سداد ${formatNumber(amountNum)}. المتبقي: ${formatNumber(newAmount)}` : `تم تحديث دين ${name}. المبلغ الجديد: ${formatNumber(newAmount)}`);
        toast({ title: `تمت عملية ال${actionText}`, description: message });

        setDebtorName("");
        setAmount("");

    } catch(error: any) {
        console.error("Error updating debt:", error);
        toast({ title: "خطأ", description: error.message || "فشلت عملية تحديث الدين.", variant: "destructive" });
    }
  };
  
  const selectedDebtorRecord = selectedDebtor ? debtRecords.find(s => s.debtor_name === selectedDebtor) : null;

  const handleGenerateInvoice = () => {
    if (!selectedDebtorRecord || !lastPayment) return;
    setIsInvoiceDialogOpen(true);

    const now = new Date();
    const dueDate = new Date();
    dueDate.setDate(now.getDate() + 14);

    const generatedInvoice: InvoiceDetails = {
        invoiceNumber: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
        issueDate: now.toISOString().split('T')[0],
        dueDate: dueDate.toISOString().split('T')[0],
    };
    setInvoice(generatedInvoice);
  };

  const refreshData = useCallback(() => {
    fetchDataFromLocalStorage();
    toast({ title: "تم تحديث البيانات المحلية."});
  }, []);

  if (loading) {
    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-background">
            <RefreshCw className="h-12 w-12 animate-spin text-primary" />
            <p className="mt-4 text-lg text-muted-foreground">جاري تحميل البيانات...</p>
        </div>
    );
  }

  return (
    <div dir="rtl" className="p-4 app-container">
      <div className="absolute top-4 left-4 z-50 no-print">
        <ThemeToggle />
      </div>

      <div className="max-w-6xl mx-auto w-full">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
          
          <div className="lg:col-span-2 flex flex-col gap-6">
            <Card className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-lg border-white/30 shadow-xl shadow-slate-500/5 hover:shadow-slate-500/10 transition-all duration-300 no-print">
              <CardHeader className="flex flex-row items-center justify-between bg-gradient-to-r from-slate-500/8 to-blue-500/8 rounded-t-lg">
                <CardTitle className="text-2xl font-bold text-foreground flex items-center gap-2">
                  <div className="w-3 h-3 bg-gradient-to-r from-slate-400 to-blue-400 rounded-full"></div>
                  نظام إدارة الديون
                </CardTitle>
                <div className="text-sm text-muted-foreground flex items-center gap-2">
                    <UserIcon className="h-5 w-5 text-green-400" />
                    <span>مستخدم محلي</span>
                    <div className="flex items-center gap-1 text-green-500">
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                      <span className="text-xs">متاح دون إنترنت</span>
                    </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {selectedDebtorRecord && (
                  <div className="p-3 bg-debt-card rounded-lg border-2 border-debt-accent text-center">
                    <p className="text-md">
                      إجمالي ديون {selectedDebtorRecord.debtor_name}: 
                      <span className="font-bold text-debt-accent"> {formatNumber(selectedDebtorRecord.amount)} دينار</span>
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 touch-manipulation">
                    <Input
                      placeholder="الاسم"
                      value={debtorName}
                      onChange={(e) => setDebtorName(e.target.value)}
                      className="text-base" // Better for mobile
                    />
                    <Input
                      placeholder="المبلغ"
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="text-base" // Better for mobile
                    />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Button
                    onClick={() => recordOrPayDebt(true)}
                    className="bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold py-3 touch-manipulation shadow-md hover:shadow-lg transition-all duration-300 transform hover:scale-102"
                  >
                    تسديد الدين
                  </Button>
                  <Button
                    onClick={() => recordOrPayDebt(false)}
                    className="bg-gradient-to-r from-slate-400 to-blue-400 hover:from-slate-500 hover:to-blue-500 text-white font-semibold py-3 touch-manipulation shadow-md hover:shadow-lg transition-all duration-300 transform hover:scale-102"
                  >
                    تسجيل دين
                  </Button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Button
                      onClick={refreshData}
                      variant="outline"
                      className="w-full py-3 font-semibold touch-manipulation border-2 border-slate-300/60 hover:border-slate-400 hover:bg-slate-400/8 transition-all duration-300 transform hover:scale-102"
                    >
                      <RefreshCw className="h-5 w-5 ml-2" />
                      تحديث القائمة
                    </Button>
                    <Button
                      onClick={handleGenerateInvoice}
                      disabled={!selectedDebtorRecord || !lastPayment}
                      variant="outline"
                      className="w-full py-3 font-semibold border-2 border-blue-300/60 hover:border-blue-400 hover:bg-blue-400/8 touch-manipulation transition-all duration-300 transform hover:scale-102 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <FileText className="h-5 w-5 ml-2" />
                      إنشاء فاتورة
                    </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-lg border-white/30 shadow-xl shadow-blue-500/5 hover:shadow-blue-500/10 transition-all duration-300 no-print">
              <CardHeader className="bg-gradient-to-r from-blue-500/8 to-green-500/8 rounded-t-lg">
                <CardTitle className="text-xl text-center flex items-center justify-center gap-2">
                  <div className="w-2 h-2 bg-gradient-to-r from-blue-400 to-green-400 rounded-full"></div>
                  الديون المسجلة ({filteredRecords.length})
                  <div className="w-2 h-2 bg-gradient-to-r from-green-400 to-blue-400 rounded-full"></div>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="relative mb-4">
                  <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    placeholder="ابحث..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pr-10"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto p-2 border rounded-lg bg-background/50 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {filteredRecords.length > 0 ? (
                      filteredRecords.map((record) => (
                        <Card
                          key={record.id}
                          className={`cursor-pointer transition-all duration-300 hover:scale-102 hover:-translate-y-1 ${
                            selectedDebtor === record.debtor_name 
                              ? 'bg-gradient-to-br from-slate-400 to-blue-400 text-white border-slate-400/50 shadow-md shadow-slate-400/20' 
                              : 'bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm hover:bg-gradient-to-br hover:from-slate-50 hover:to-blue-50 dark:hover:from-gray-700/90 dark:hover:to-slate-900/30 shadow-md hover:shadow-lg'
                          }`}
                          onClick={() => {
                            setSelectedDebtor(record.debtor_name);
                            setDebtorName(record.debtor_name);
                            setAmount("");
                            setLastPayment(null);
                          }}
                        >
                          <CardContent className="p-4 text-center relative overflow-hidden">
                            {/* Decorative gradient overlay */}
                            <div className="absolute inset-0 bg-gradient-to-br from-transparent via-white/5 to-transparent opacity-50"></div>
                            
                            <div className="relative z-10">
                              <h3 className="font-semibold text-sm mb-2 flex items-center justify-center gap-2">
                                <div className={`w-2 h-2 rounded-full ${
                                  selectedDebtor === record.debtor_name 
                                    ? 'bg-white' 
                                    : 'bg-gradient-to-r from-slate-400 to-blue-400'
                                }`}></div>
                                {record.debtor_name}
                              </h3>
                              <p className={`font-bold text-lg ${
                                selectedDebtor === record.debtor_name 
                                  ? 'text-white' 
                                  : 'text-transparent bg-clip-text bg-gradient-to-r from-slate-500 to-blue-500'
                              }`}>
                                {formatNumber(record.amount)} د
                              </p>
                            </div>
                          </CardContent>
                        </Card>
                      ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground col-span-full">
                      {searchTerm ? "لا توجد نتائج للبحث" : "لا توجد ديون مسجلة"}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-1 no-print space-y-6">
            <BackupManager onDataImported={refreshData} />
            
            <Card className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-lg border-white/30 shadow-xl shadow-green-500/5 hover:shadow-green-500/10 transition-all duration-300 sticky top-4">
              <CardHeader className="bg-gradient-to-r from-green-500/8 to-teal-500/8 rounded-t-lg">
                <CardTitle className="text-xl text-center flex items-center justify-center gap-2">
                  <div className="w-2 h-2 bg-gradient-to-r from-green-400 to-teal-400 rounded-full"></div>
                  الأسماء المحفوظة ({filteredLocalNames.length})
                  <div className="w-2 h-2 bg-gradient-to-r from-teal-400 to-green-400 rounded-full"></div>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Input
                    placeholder="أدخل اسم جديد..."
                    value={newLocalName}
                    onChange={(e) => setNewLocalName(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && addLocalName()}
                  />
                  <Button
                    onClick={addLocalName}
                    variant="outline"
                    size="sm"
                    className="w-full bg-gradient-to-r from-green-500/8 to-teal-500/8 hover:from-green-500/15 hover:to-teal-500/15 border-2 border-green-300/40 hover:border-green-400 transition-all duration-300 transform hover:scale-102"
                  >
                    <Plus className="h-4 w-4 ml-1" />
                    إضافة للقائمة
                  </Button>
                </div>

                <div className="relative">
                  <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="بحث في الأسماء..."
                    value={localSearchTerm}
                    onChange={(e) => setLocalSearchTerm(e.target.value)}
                    className="pr-10"
                  />
                </div>

                <div className="max-h-40 overflow-y-auto p-2 border rounded-lg bg-background/50">
                  {filteredLocalNames.length > 0 ? (
                    filteredLocalNames.map((localName) => (
                      <Card
                        key={localName.id}
                        className="cursor-pointer transition-all duration-300 hover:scale-102 hover:-translate-y-1 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm hover:bg-gradient-to-br hover:from-green-50 hover:to-teal-50 dark:hover:from-gray-700/90 dark:hover:to-green-900/30 shadow-md hover:shadow-lg mb-2"
                        onClick={() => {
                          setDebtorName(localName.name);
                          setAmount("");
                          const record = debtRecords.find(r => r.debtor_name === localName.name);
                          setSelectedDebtor(record ? localName.name : null);
                        }}
                      >
                        <CardContent className="p-3 relative overflow-hidden">
                          {/* Decorative gradient overlay */}
                          <div className="absolute inset-0 bg-gradient-to-br from-transparent via-white/5 to-transparent opacity-50"></div>
                          
                          <div className="flex justify-between items-center relative z-10">
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 bg-gradient-to-r from-green-400 to-teal-400 rounded-full"></div>
                              <span className="font-medium">{localName.name}</span>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeLocalName(localName.id);
                              }}
                              className="h-6 w-6 p-0 hover:bg-red-500/20 hover:text-red-600 transition-all duration-200 rounded-full"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      {localSearchTerm ? "لا توجد نتائج" : "لا يوجد أسماء بعد"}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
      
      <Dialog open={isInvoiceDialogOpen} onOpenChange={setIsInvoiceDialogOpen}>
        <DialogContent dir="rtl" className="sm:max-w-md printable-content">
          <DialogHeader>
            <DialogTitle>فاتورة دين</DialogTitle>
            <DialogDescription>
              هذه فاتورة تم إنشاؤها للدين المحدد.
            </DialogDescription>
          </DialogHeader>
          <div>
            {invoice && selectedDebtorRecord ? (
              <div ref={invoicePrintRef} className="space-y-4 py-4 border-t border-b p-4 my-4 bg-background text-foreground">
                 <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold text-primary">فاتورة</h3>
                    <span className="text-sm text-muted-foreground">{invoice.invoiceNumber}</span>
                </div>
                
                <div className="text-sm space-y-3 text-right">
                  <div className="space-y-1">
                      <h4 className="font-semibold">من:</h4>
                      <p className="text-muted-foreground">صاحب الدين</p>
                      <h4 className="font-semibold pt-1">تاريخ الإصدار:</h4>
                      <p className="text-muted-foreground">{invoice.issueDate}</p>
                  </div>
                  <div className="border-t border-dashed my-2"></div>
                  <div className="space-y-1">
                      <h4 className="font-semibold">إلى:</h4>
                      <p className="text-muted-foreground">{selectedDebtorRecord.debtor_name}</p>
                      <h4 className="font-semibold pt-1">تاريخ الاستحقاق:</h4>
                      <p className="text-muted-foreground">{invoice.dueDate}</p>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-2">
                   <div className="flex justify-between items-center">
                      <span>المبلغ الإجمالي</span>
                      <span className="font-bold">{formatNumber(selectedDebtorRecord.amount + (lastPayment || 0))} دينار</span>
                   </div>
                   <div className="flex justify-between items-center text-success">
                      <span>المدفوع</span>
                      <span className="font-bold">{formatNumber(lastPayment || 0)} دينار</span>
                   </div>
                   <div className="flex justify-between items-center font-bold text-lg border-t pt-2 mt-2">
                      <span>المبلغ المتبقي</span>
                      <span className="text-debt-accent">{formatNumber(selectedDebtorRecord.amount)} دينار</span>
                   </div>
                </div>
              </div>
            ) : (
               <div className="text-center p-8">
                  <p>لم نتمكن من إنشاء الفاتورة. يرجى المحاولة مرة أخرى.</p>
               </div>
            )}
          </div>
          <DialogFooter className="sm:justify-start">
            <Button onClick={() => setIsInvoiceDialogOpen(false)} variant="outline">إغلاق</Button>
            <Button onClick={handleExportPDF} disabled={!invoice}>
              <Download className="ml-2 h-4 w-4" />
              تصدير PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
};
