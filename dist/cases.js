const CASES=[
  {
    "id": "T01",
    "group": "standard",
    "headers": [
      "订单号",
      "实付金额",
      "退款金额"
    ],
    "gold": [
      1,
      2,
      3
    ]
  },
  {
    "id": "T02",
    "group": "standard",
    "headers": [
      "order_id",
      "paid",
      "refund"
    ],
    "gold": [
      1,
      2,
      3
    ]
  },
  {
    "id": "T03",
    "group": "aliases",
    "headers": [
      "交易编号",
      "实收金额",
      "已退金额"
    ],
    "gold": [
      1,
      2,
      3
    ]
  },
  {
    "id": "T04",
    "group": "aliases",
    "headers": [
      " 流水号 ",
      "支 付 金 额",
      "退款金额"
    ],
    "gold": [
      1,
      2,
      3
    ]
  },
  {
    "id": "T05",
    "group": "aliases",
    "headers": [
      "Order ID",
      "Amount Paid",
      "Refunded"
    ],
    "gold": [
      1,
      2,
      3
    ]
  },
  {
    "id": "T06",
    "group": "aliases",
    "headers": [
      "订单号",
      "买家实际付款",
      "已退给客户"
    ],
    "gold": [
      1,
      2,
      3
    ]
  },
  {
    "id": "T07",
    "group": "distractor",
    "headers": [
      "订单号",
      "预计实付金额",
      "实付金额",
      "退款金额"
    ],
    "gold": [
      1,
      3,
      4
    ]
  },
  {
    "id": "T08",
    "group": "distractor",
    "headers": [
      "流水号",
      "支付金额",
      "申请退款金额",
      "退款金额"
    ],
    "gold": [
      1,
      2,
      4
    ]
  },
  {
    "id": "T09",
    "group": "distractor",
    "headers": [
      "Order ID",
      "expected_paid",
      "paid",
      "requested_refund",
      "refund"
    ],
    "gold": [
      1,
      3,
      5
    ]
  },
  {
    "id": "T10",
    "group": "missing",
    "headers": [
      "订单号",
      "实付金额",
      "计划退款金额"
    ],
    "gold": null
  },
  {
    "id": "T11",
    "group": "missing",
    "headers": [
      "订单号",
      "应收金额",
      "已退金额"
    ],
    "gold": null
  },
  {
    "id": "T12",
    "group": "ambiguous",
    "headers": [
      "订单号",
      "实付金额",
      "实付金额",
      "退款金额"
    ],
    "gold": null
  },
  {
    "id": "T13",
    "group": "ambiguous",
    "headers": [
      "订单号",
      "流水号",
      "实付金额",
      "已退金额"
    ],
    "gold": null
  },
  {
    "id": "T14",
    "group": "missing",
    "headers": [
      "order_id",
      "paid",
      "shipping"
    ],
    "gold": null
  },
  {
    "id": "T15",
    "group": "distractor",
    "headers": [
      "主订单号",
      "订单号",
      "实收金额",
      "退款金额"
    ],
    "gold": [
      2,
      3,
      4
    ]
  },
  {
    "id": "T16",
    "group": "aliases",
    "headers": [
      "交易编号",
      "支付金额（元）",
      "已退金额（元）"
    ],
    "gold": [
      1,
      2,
      3
    ]
  }
]
;
