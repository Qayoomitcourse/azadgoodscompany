import "server-only";
import { reader } from "./sanity";
import { loadLedger, settingsOf } from "./ledger";
import { loadBooks } from "./books";
import { monthBalanceOf } from "./ledger-pure";
import type { Charge, Expense, Flat, Payment } from "./types";

export type MonthlyFlatRow = {
  flat:string; occupantId:string; occupant:string; role:string; isCurrent:boolean;
  carryForward:number; currentCharge:number; currentPayments:number; currentBalance:number; credit:number;
};
export type MonthlySnapshot = {
  period:string; flatRows:MonthlyFlatRow[];
  opening:number; current:number; collected:number; closing:number;
  bill:number; paid:number; outstanding:number;
  cashOpening:number; bankOpening:number; cash:number; bank:number; totalFunds:number;
};

/** Reproducible month-end calculation used both for the pre-close review and the saved closing snapshot. */
export async function buildMonthlySnapshot(period:string):Promise<MonthlySnapshot>{
  await loadLedger(); // ensure legacy flat-level records have a current occupant account before reporting
  const [flats,charges,pays,expenses,books,occupants,settings,depositRows]=await Promise.all([
    reader.fetch<Flat[]>(`*[_type=="flat" && !defined(deletedAt)]`),
    reader.fetch<Charge[]>(`*[_type=="charge"]`),
    reader.fetch<Payment[]>(`*[_type=="payment" && !defined(cancelledAt)]`),
    reader.fetch<Expense[]>(`*[_type=="expense" && !defined(cancelledAt)]`),
    loadBooks(),
    reader.fetch<{_id:string;flat:string;personName:string;role:string;isCurrent:boolean}[]>(`*[_type=="occupant"]{_id,flat,personName,role,isCurrent}`),
    settingsOf(),
    reader.fetch<{amountPaise:number;at:string}[]>(`*[_type=="cashDeposit"]{amountPaise,at}`),
  ]);
  const flatRows:MonthlyFlatRow[]=occupants.flatMap(o=>{
    const f=flats.find(x=>x.number===o.flat);
    return f?[{flat:f.number,occupantId:o._id,occupant:o.personName,role:o.role,isCurrent:o.isCurrent,...monthBalanceOf(f,charges,pays,period,o._id)}]:[];
  });
  const opening=flatRows.reduce((a,x)=>a+x.carryForward,0);
  const current=flatRows.reduce((a,x)=>a+x.currentCharge,0);
  const collected=pays.filter(p=>p.at.slice(0,7)===period).reduce((a,p)=>a+p.amountPaise,0);
  const closing=flatRows.reduce((a,x)=>a+x.currentBalance,0);
  const startDate=`${period}-01`, endDate=`${period}-31`;
  const inBillPeriod=expenses.filter(e=>(e.period||e.date.slice(0,7))===period&&!e.cancelledAt&&e.at.slice(0,10)<=endDate);
  const groups=new Map<string,Expense[]>();
  for(const e of inBillPeriod){const key=e.billGroup||e._id;groups.set(key,[...(groups.get(key)||[]),e]);}
  const bill=[...groups.values()].reduce((sum,rows)=>sum+(rows[0]?.billTotalPaise??rows.reduce((a,e)=>a+e.amountPaise,0)),0);
  const paid=expenses.filter(e=>(e.paidDate||e.date)<=endDate&&e.at.slice(0,10)<=endDate&&!e.cancelledAt&&e.status!=="outstanding").reduce((a,e)=>a+e.amountPaise,0);
  const allGroups=new Map<string,Expense[]>();
  for(const e of expenses.filter(e=>!e.cancelledAt&&e.at.slice(0,10)<=endDate&&(e.period||e.date.slice(0,7))<=period)){const key=e.billGroup||e._id;allGroups.set(key,[...(allGroups.get(key)||[]),e]);}
  const outstanding=[...allGroups.values()].reduce((sum,rows)=>{const total=rows[0]?.billTotalPaise??rows.reduce((a,e)=>a+e.amountPaise,0);const paidBefore=rows.filter(e=>e.status!=="outstanding"&&(e.paidDate||e.date)<=endDate).reduce((a,e)=>a+e.amountPaise,0);return sum+Math.max(0,total-paidBefore);},0);
  const receiptsThrough=pays.filter(p=>p.at.slice(0,10)<=endDate), receiptsBefore=pays.filter(p=>p.at.slice(0,10)<startDate);
  const expensePaymentsThrough=expenses.filter(e=>e.status!=="outstanding"&&!e.cancelledAt&&e.at.slice(0,10)<=endDate&&(e.paidDate||e.date)<=endDate);
  const expensePaymentsBefore=expenses.filter(e=>e.status!=="outstanding"&&!e.cancelledAt&&e.at.slice(0,10)<startDate&&(e.paidDate||e.date)<startDate);
  const cashDepositsThrough=depositRows.filter(d=>d.at.slice(0,10)<=endDate).reduce((a,d)=>a+d.amountPaise,0);
  const cashDepositsBefore=depositRows.filter(d=>d.at.slice(0,10)<startDate).reduce((a,d)=>a+d.amountPaise,0);
  const withdrawalsThrough=books.liveWd.filter(w=>w.date<=endDate).reduce((a,w)=>a+w.amountPaise,0);
  const withdrawalsBefore=books.liveWd.filter(w=>w.date<startDate).reduce((a,w)=>a+w.amountPaise,0);
  const adjustmentsThrough=books.adjs.filter(a=>a.at.slice(0,10)<=endDate), adjustmentsBefore=books.adjs.filter(a=>a.at.slice(0,10)<startDate);
  const cashOpening=(settings.openingCash??0)+receiptsBefore.filter(p=>p.mode==="cash").reduce((a,p)=>a+p.amountPaise,0)-expensePaymentsBefore.filter(e=>e.mode==="cash").reduce((a,e)=>a+e.amountPaise,0)-cashDepositsBefore+withdrawalsBefore+adjustmentsBefore.filter(a=>a.account==="cash").reduce((a,x)=>a+x.deltaPaise,0);
  const bankOpening=(settings.openingBank??0)+receiptsBefore.filter(p=>p.mode==="bank").reduce((a,p)=>a+p.amountPaise,0)+cashDepositsBefore-withdrawalsBefore-expensePaymentsBefore.filter(e=>e.mode==="bank").reduce((a,e)=>a+e.amountPaise,0)+adjustmentsBefore.filter(a=>a.account==="bank").reduce((a,x)=>a+x.deltaPaise,0);
  const cash=(settings.openingCash??0)+receiptsThrough.filter(p=>p.mode==="cash").reduce((a,p)=>a+p.amountPaise,0)-expensePaymentsThrough.filter(e=>e.mode==="cash").reduce((a,e)=>a+e.amountPaise,0)-cashDepositsThrough+withdrawalsThrough+adjustmentsThrough.filter(a=>a.account==="cash").reduce((a,x)=>a+x.deltaPaise,0);
  const bank=(settings.openingBank??0)+receiptsThrough.filter(p=>p.mode==="bank").reduce((a,p)=>a+p.amountPaise,0)+cashDepositsThrough-withdrawalsThrough-expensePaymentsThrough.filter(e=>e.mode==="bank").reduce((a,e)=>a+e.amountPaise,0)+adjustmentsThrough.filter(a=>a.account==="bank").reduce((a,x)=>a+x.deltaPaise,0);
  return {period,flatRows,opening,current,collected,closing,bill,paid,outstanding,cashOpening,bankOpening,cash,bank,totalFunds:cash+bank};
}
