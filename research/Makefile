# full pipeline is ~5 min on a laptop, most of it the random forests
PY ?= python

all: data experiments power-creep figures export

data:
	$(PY) -m pokestudy.data

experiments:
	$(PY) -m pokestudy.experiments

power-creep:
	$(PY) -m pokestudy.power_creep

figures:
	$(PY) -m pokestudy.figures

export:
	$(PY) -m pokestudy.export

test:
	$(PY) -m pytest -q

.PHONY: all data experiments power-creep figures export test
