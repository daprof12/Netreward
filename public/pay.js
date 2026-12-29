/*
 * NetReward Pay button.
 *
 * Safe way: your server creates the checkout, so the key and the price stay with you.
 *   <script src="https://netreward.online/pay.js" data-checkout-endpoint="/create-netreward-checkout" data-order-id="1234"></script>
 * The button sends POST { order_id } to that address. Answer with the JSON you get from checkout-sessions; it holds checkout_url.
 *
 * Old way: data-api-key and data-amount in the page. It still works, but anyone can read the key and change the amount.
 * If you use it, check amount_nrt in the payment.completed message before you deliver.
 */
(function() {
  let currentScript = document.currentScript;
  if (!currentScript) {
    const scripts = document.getElementsByTagName('script');
    for (let i = 0; i < scripts.length; i++) {
      if (scripts[i].src && scripts[i].src.includes('pay.js')) {
        currentScript = scripts[i];
        break;
      }
    }
  }
  if (!currentScript) return;

  const endpoint = currentScript.getAttribute('data-checkout-endpoint');
  const apiKey = currentScript.getAttribute('data-api-key');
  const amount = currentScript.getAttribute('data-amount');
  const currency = currentScript.getAttribute('data-currency') || 'USD';
  const orderId = currentScript.getAttribute('data-order-id');
  const successUrl = currentScript.getAttribute('data-success-url');
  const cancelUrl = currentScript.getAttribute('data-cancel-url');
  const attachTo = currentScript.getAttribute('data-attach-to');
  const containerId = currentScript.getAttribute('data-container');
  
  if (!endpoint && (!apiKey || !amount)) {
    console.error('[NetReward Pay] Add data-checkout-endpoint to the script tag.');
    return;
  }
  if (!endpoint) console.warn('[NetReward Pay] Your API key and price are readable in this page. Use data-checkout-endpoint instead.');

  let targetBtn;

  if (attachTo) {
    targetBtn = document.querySelector(attachTo);
    if (!targetBtn) {
      console.warn(`[NetReward Pay] Could not find element matching data-attach-to="${attachTo}"`);
      return;
    }
  } else {
    targetBtn = document.createElement('button');
    targetBtn.type = 'button';
    targetBtn.className = 'netreward-pay-btn';
    targetBtn.style.cssText = 'background: #2D2D2D; color: #FFF; border: 1px solid #444; border-radius: 8px; padding: 12px 24px; font-size: 16px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; transition: all 0.2s; box-shadow: 0 4px 6px rgba(0,0,0,0.1); width: 100%; max-width: 300px; font-family: system-ui, -apple-system, sans-serif;';
    
    targetBtn.onmouseover = () => targetBtn.style.background = '#3D3D3D';
    targetBtn.onmouseout = () => targetBtn.style.background = '#2D2D2D';

    targetBtn.innerHTML = `
      <img src="https://pmpeyfkbqipfnhokfksl.supabase.co/storage/v1/object/public/assets/nrt-logo.png" width="24" height="24" style="border-radius: 50%;" alt="NRT" />
      <span>Pay with NetReward</span>
    `;

    if (containerId) {
      const container = document.querySelector(containerId);
      if (container) {
        if (container.querySelector('.netreward-pay-btn')) return; // Prevent double rendering in React Strict Mode
        container.appendChild(targetBtn);
      }
      else currentScript.parentNode.insertBefore(targetBtn, currentScript);
    } else {
      if (currentScript.parentNode.querySelector('.netreward-pay-btn')) return;
      currentScript.parentNode.insertBefore(targetBtn, currentScript);
    }
  }

  targetBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    
    // For dynamic amounts (e.g. reading from a form)
    let finalAmount = amount;
    if (!endpoint && amount === "dynamic") {
      const amountInput = document.querySelector('[name="amount"], #amount');
      if (amountInput && amountInput.value) {
        finalAmount = amountInput.value;
      } else {
        alert("Please enter an amount");
        return;
      }
    }

    const originalText = targetBtn.innerHTML;
    targetBtn.innerHTML = `<span style="display:inline-block; width:16px; height:16px; border:2px solid #fff; border-radius:50%; border-top-color:transparent; animation: nrt-spin 1s linear infinite;"></span> Processing...`;
    targetBtn.disabled = true;

    try {
      const res = await fetch(endpoint || 'https://pmpeyfkbqipfnhokfksl.supabase.co/functions/v1/checkout-sessions', {
        method: 'POST',
        headers: endpoint ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json', 'x-sp-api-key': apiKey },
        body: JSON.stringify(endpoint ? { order_id: orderId } : {
          amount: parseFloat(finalAmount),
          currency: currency,
          order_id: orderId,
          success_url: successUrl,
          cancel_url: cancelUrl
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create session');

      if (!/^https:\/\//.test(data.checkout_url || '')) throw new Error('No payment address received');
      window.location.href = data.checkout_url;
    } catch (err) {
      console.error('[NetReward Pay] Error:', err);
      let note = document.getElementById('nrt-pay-error');
      if (!note) {
        note = document.createElement('p');
        note.id = 'nrt-pay-error';
        note.setAttribute('role', 'alert');
        note.style.cssText = 'color:#dc2626;font:14px system-ui,sans-serif;margin:8px 0 0';
        targetBtn.after(note);
      }
      note.textContent = 'The payment could not start. Please try again.';
      targetBtn.innerHTML = originalText;
      targetBtn.disabled = false;
    }
  });

  if (!attachTo && !document.getElementById('nrt-pay-styles')) {
    const style = document.createElement('style');
    style.id = 'nrt-pay-styles';
    style.textContent = `@keyframes nrt-spin { to { transform: rotate(360deg); } }`;
    document.head.appendChild(style);
  }
})();
