# CellWire · 100-second demo

From the repository root, run `cd web && npm ci && npm run dev`. Open the local address Vite prints. Use a 1440 × 900 window if available. On a first visit, use **Skip walkthrough** for this timed demo. You can reopen **Walkthrough** in the header at any time. Start in **Cell view** with **Plain English** selected.

## 0:00–0:25 · Follow one signal

**On screen**
Open **EGFR bypass**. Switch to **Before drug**, then **After drug**. Press **Trace signal**. Let the trace finish, then select the first arrow and show its PubMed link.

**Narration**
“Can a signal still reach cell growth when this receptor is blocked? Watch the red cross appear on EGFR. CellWire finds a different route. Each arrow comes from a relationship in the graph. Click one and you can read the evidence behind it.”

## 0:25–0:45 · Explore the network

**On screen**
Close the evidence sheet. Select **Network**, hover over a molecule, then return to **Cell view**. Choose **mTOR rebound** and switch **Plain English** to **Molecular**. Open **Evidence**.

**Narration**
“Here’s the surrounding network. Relate runs locally in this browser. It can also find loops. Follow this one around to its starting point. Each step has a sign. Together they tell us this loop is inhibitory. The diagram shows a possible connection, without predicting how a patient will respond.”

## 0:45–1:10 · Inspect a temporary change

**On screen**
Close **Pathway evidence**. Open **Mutation lab**. Select another mutation, then expand **Rollback verified** to compare the two topology digests.

**Narration**
“Watch the network change inside a transaction. CellWire queries the temporary graph for growth paths, feedback loops and apoptosis paths. Then it rolls the changes back and compares the graph’s connections with the original.”

## 1:10–1:40 · Show the underlying queries

**On screen**
Open **Cypher inspector** in the bottom bar. Expand a logged query. Choose **Custom Cypher** and **Execute on Relate WASM**. Close the dialog and open **Verification**. Expand a category to show individual checks. End in **Cell view**.

**Narration**
“These are the queries the explorer ran. You can also write and execute your own Cypher. Our saved verification report includes independent graph traversal checks, positive and negative controls, and regressions. The project includes a persistent Relate store for reproducing those checks. The interactive explorer runs entirely in your browser.”
