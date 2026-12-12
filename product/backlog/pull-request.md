<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* the following parameters should be configurable by passing an object to the rule in the config:
MINIMUM_WORDS = 30
MINIMUM_SHARED_TRIGRAMS = 10
MERGE_THRESHOLD = 0.55
RELATED_THRESHOLD = 0.35
MINIMUM_FILES = 3

* files in a rule directory should not be named identically to the rulle directory. instead each should have a meaningful name based on the contained code.