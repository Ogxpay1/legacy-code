const dates = [
  '2026-09-30T09:14:00.000Z',
  '2026-09-29T16:42:00.000Z',
  '2026-09-29T11:08:00.000Z',
  '2026-09-28T14:26:00.000Z',
  '2026-09-27T08:53:00.000Z',
  '2026-09-26T19:17:00.000Z'
]

export const demoOperations = {
  payments: [
    { id: 'demo-pay-2104', user: 'Ada Okafor', amount: 45000, method: 'Paystack', reference: 'OGX-PS-2104', status: 'Successful', date: dates[0] },
    { id: 'demo-pay-2103', user: 'Tunde Bello', amount: 18500, method: 'Bank transfer', reference: 'OGX-BT-2103', status: 'Pending', date: dates[1] },
    { id: 'demo-pay-2102', user: 'Mina Yusuf', amount: 9200, method: 'Paystack', reference: 'OGX-PS-2102', status: 'Failed', date: dates[2] }
  ],
  airtime: [
    { id: 'demo-air-941', user: 'Ada Okafor', network: 'MTN', phone: '+234 803 555 0192', amount: 2500, reference: 'AIR-OGX-941', status: 'Successful', date: dates[0] },
    { id: 'demo-air-940', user: 'Tunde Bello', network: 'Airtel', phone: '+234 802 440 6610', amount: 1000, reference: 'AIR-OGX-940', status: 'Pending', date: dates[1] },
    { id: 'demo-air-939', user: 'Mina Yusuf', network: 'Glo', phone: '+234 805 119 2004', amount: 5000, reference: 'AIR-OGX-939', status: 'Successful', date: dates[2] }
  ],
  data: [
    { id: 'demo-data-661', user: 'Ada Okafor', network: 'MTN', phone: '+234 803 555 0192', plan: '10 GB / 30 days', amount: 6500, reference: 'DATA-OGX-661', status: 'Successful', date: dates[0] },
    { id: 'demo-data-660', user: 'Tunde Bello', network: '9mobile', phone: '+234 802 440 6610', plan: '3 GB / 7 days', amount: 1800, reference: 'DATA-OGX-660', status: 'Failed', date: dates[1] },
    { id: 'demo-data-659', user: 'Mina Yusuf', network: 'Airtel', phone: '+234 805 119 2004', plan: '5 GB / 30 days', amount: 3500, reference: 'DATA-OGX-659', status: 'Successful', date: dates[2] }
  ],
  crypto: [
    { id: 'demo-crypto-318', user: 'Ada Okafor', asset: 'BTC', side: 'Buy', amount: '0.0012 BTC', price: 98500000, total: 118200, reference: 'CR-OGX-318', status: 'Successful', date: dates[0] },
    { id: 'demo-crypto-317', user: 'Tunde Bello', asset: 'ETH', side: 'Sell', amount: '0.08 ETH', price: 4120000, total: 329600, reference: 'CR-OGX-317', status: 'Pending', date: dates[3] },
    { id: 'demo-crypto-316', user: 'Mina Yusuf', asset: 'USDT', side: 'Buy', amount: '125 USDT', price: 1545, total: 193125, reference: 'CR-OGX-316', status: 'Successful', date: dates[4] }
  ]
}