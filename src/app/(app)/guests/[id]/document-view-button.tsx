"use client";
import { useState } from "react";
export function DocumentViewButton({documentId}:{documentId:string}){const[busy,setBusy]=useState(false);return <button className="button button-quiet" disabled={busy} onClick={async()=>{setBusy(true);try{const response=await fetch(`/api/documents/${documentId}/authorize`,{method:"POST"});const data=await response.json();if(!response.ok)throw new Error(data.error);window.open(data.url,"_blank","noopener,noreferrer")}finally{setBusy(false)}}}>{busy?"Authorizing…":"View"}</button>}
