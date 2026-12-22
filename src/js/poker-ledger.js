// Station 21's ledger. The U.S. federal budget every car of The Sovereign reads, in billions of dollars, and the
// ten-year sum its last car runs. Refresh the year below each October, when Treasury closes the books.
(() => {
  "use strict";
  const BL=window.BL;
  // Fiscal 2026, by budget function. Medicare is net of premiums. Everything else is what remains of the total.
  const receipts=5403.3,outlays=7395.8,debt=32425;
  const lines=[
    {id:"security",name:"Social Security",amount:1667.1},{id:"medicare",name:"Medicare",amount:1072.6},
    {id:"interest",name:"Interest",amount:1051.8},{id:"health",name:"Other health",amount:1025.6},
    {id:"military",name:"Military",amount:965.2},{id:"income",name:"Income support",amount:694.2},
    {id:"veterans",name:"Veterans",amount:416.2}
  ];
  lines.push({id:"rest",name:"Everything else",amount:outlays-lines.reduce((sum,l)=>sum+l.amount,0)});
  const sources=[
    {title:"Treasury · Fiscal 2026 results",url:"https://fiscaldata.treasury.gov/datasets/monthly-treasury-statement/",date:"30 September 2026"},
    {title:"Treasury · Debt to the penny",url:"https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/",date:"30 September 2026"},
    {title:"CBO · Budget outlook, 2026 to 2036",url:"https://www.cbo.gov/publication/61882",date:"February 2026"},
    {title:"CBO · If interest rates were higher",url:"https://www.cbo.gov/publication/62809",date:"October 2026"}
  ];
  // The economy's size, from Treasury's and CBO's shares of it: this year, then as CBO projects 2036.
  const economy=32500,economy2036=46700;
  // Yearly growth of receipts and of spending apart from interest, the rate on new loans, and the share of the debt
  // that takes it each year. Fitted together to CBO's published path; the unit tier holds every target within 5%.
  const GROWTH={receipts:.0438,spending:.0382},NEW_RATE=.0375,ROLL=.25;
  const interest=lines[2].amount;
  // $100bn tokens. Whole ones first, then the largest remainders, so the lines always make the total.
  const tokens=()=>{
    const total=Math.round(outlays/100),taxes=Math.round(receipts/100);
    const parts=lines.map(l=>Math.floor(l.amount/100));
    const order=lines.map((_,i)=>i).sort((a,b)=>lines[b].amount%100-lines[a].amount%100);
    for(let i=0,left=total-parts.reduce((sum,n)=>sum+n,0);i<left;i++)parts[order[i]]++;
    return {receipts:taxes,outlays:total,borrowed:total-taxes,lines:parts};
  };
  // Ten years of one fix, held throughout: taxes up by a fraction, spending cut by an amount a year, rates moved by
  // points, or spending growing at another pace. It leaves out what the fix does to the economy.
  const decade=({tax=0,cut=0,rates=0,growth=GROWTH.spending})=>{
    let income=receipts*(1+tax),spend=Math.max(0,outlays-interest-cut),owed=debt,rate=interest/32000;
    let borrowed=0,bill=0,gap=0;
    for(let year=0;year<10;year++){
      rate+=(NEW_RATE+rates/100-rate)*ROLL;
      income*=1+GROWTH.receipts;spend*=1+growth;
      bill=rate*(owed+.5*Math.max(0,owed && spend-income));
      gap=spend+bill-income;borrowed+=gap;owed=Math.max(0,owed+gap);
    }
    const share=owed/economy2036;
    // Stopped is no new borrowing by the tenth year. Held is a debt no larger beside the economy than today's.
    return {borrowed,deficit:gap,interest:bill,receipts:income,outlays:spend+bill,debt:owed,share,
      mark:gap<=0?"stopped":share<=debt/economy?"held":"rolling"};
  };
  BL.pokerLedger={year:2026,closed:"30 September 2026",receipts,outlays,deficit:outlays-receipts,debt,economy,lines,sources,tokens,decade};
})();
