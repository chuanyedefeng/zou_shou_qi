const table = require('../../table')()
Page({
  ...table,
  start(e) { table.start.call(this, e.currentTarget.dataset.mode) },
  select(e) { table.select.call(this, e.currentTarget.dataset.index) }
})
